-- Weekly single-place cash-on-departure booking. No payment processor.
begin;
alter table public.booking_orders add column weekly_safari_date date;
create unique index booking_weekly_safari_one_place
  on public.booking_orders (weekly_safari_date) where weekly_safari_date is not null;
alter table public.booking_orders drop constraint booking_orders_total_cents_check;
alter table public.booking_orders add constraint booking_orders_total_cents_check
  check (total_cents > 0 or (total_cents = 0 and weekly_safari_date is not null));
alter table public.booking_orders add constraint booking_weekly_safari_single_adult
  check (weekly_safari_date is null or (adults = 1 and children = 0 and infants = 0));

alter table public.booking_orders drop constraint booking_orders_payment_status_check;
alter table public.booking_orders add constraint booking_orders_payment_status_check
check (payment_status in ('pending','paid','failed','partially_refunded','refunded')
   or (payment_status='cash_on_site' and weekly_safari_date is not null and payment_id is null));

create function public.booking_reserve_weekly_safari(
  p_request jsonb, p_request_hash text, p_token_hash text, p_client_hash text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  local_now timestamp := clock_timestamp() at time zone 'Africa/Cairo';
  departure date := local_now::date + 1;
  starts timestamptz := (departure + time '14:00') at time zone 'Africa/Cairo';
  cutoff timestamptz := (local_now::date + time '14:20') at time zone 'Africa/Cairo';
  program public.booking_programs;
  existing public.booking_orders;
  result public.booking_orders;
  key uuid := (p_request->>'idempotencyKey')::uuid;
  zone text := p_request->>'transferZone';
  total int;
begin
  perform pg_advisory_xact_lock(hashtextextended('weekly-safari:' || departure::text, 0));
  select * into existing from public.booking_orders where idempotency_key=key;
  if found then
    if existing.weekly_safari_date is null or existing.request_hash<>p_request_hash or existing.status_token_hash<>p_token_hash then
      return jsonb_build_object('error','SESSION_CONFLICT');
    end if;
    return jsonb_build_object('order',to_jsonb(existing));
  end if;

  -- Recheck wall clock after obtaining lock.
  local_now := clock_timestamp() at time zone 'Africa/Cairo';
  if departure <> local_now::date + 1 or extract(isodow from local_now)<>4
     or local_now::time < time '14:00' or local_now::time >= time '14:20' then
    return jsonb_build_object('error','WEEKLY_CLOSED');
  end if;

  select * into program from public.booking_programs where slug='super-safari' and enabled;
  if not found or program.whop_product_id is null
     or not ('14:00' = any(program.departure_times)) or not (5 = any(program.operating_weekdays)) then
    return jsonb_build_object('error','WEEKLY_UNAVAILABLE');
  end if;
  if p_request->>'termsVersion' is distinct from program.terms_version then
    return jsonb_build_object('error','TERMS_CHANGED');
  end if;
  if zone is null or zone not in ('hurghada','needs_review','makadi','sahl_hasheesh','safaga','el_gouna') then
    return jsonb_build_object('error','INVALID_ZONE');
  end if;
  total := case when zone in ('hurghada','needs_review') then 0 else 1000 end;
  if p_request->>'expectedTotalCents' is distinct from total::text
     or (zone='needs_review' and p_request->>'transferFollowupAccepted' is distinct from 'true') then
    return jsonb_build_object('error','TRANSFER_CHANGED');
  end if;
  if exists (select 1 from public.booking_orders where weekly_safari_date=departure) then
    return jsonb_build_object('error','WEEKLY_SOLD_OUT');
  end if;

  insert into public.booking_orders (
    idempotency_key, request_hash, status_token_hash, program_id, program_name, starts_at,
    whop_product_id, adults, children, infants, transfer_zone, customer,
    total_cents, line_items, terms_version, cancellation_terms, client_hash,
    weekly_safari_date, checkout_expires_at, booking_status, payment_status
  ) values (
    key,p_request_hash,p_token_hash,program.id,'Heti ajándék Super Safari', starts,
    program.whop_product_id,1,0,0,zone,p_request->'customer',
    total,jsonb_build_array(jsonb_build_object('label','Heti ajándék Super Safari','amountCents',0)) ||
      case when total > 0 then jsonb_build_array(jsonb_build_object('label','Szállodai transzfer (készpénz)','amountCents',total)) else '[]'::jsonb end,
    program.terms_version,program.cancellation_terms,p_client_hash,
    departure,cutoff,'confirmed','cash_on_site'
  ) returning * into result;
  return jsonb_build_object('order',to_jsonb(result));
end;
$$;
revoke all on function public.booking_reserve_weekly_safari(jsonb,text,text,text) from public,anon,authenticated;
grant execute on function public.booking_reserve_weekly_safari(jsonb,text,text,text) to service_role;
CREATE OR REPLACE FUNCTION public.booking_enqueue_confirmation(p_order_id uuid, p_token_hash text, p_origin text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare o booking_orders;
begin
 select * into o from booking_orders where id=p_order_id for update;
 if o.booking_status<>'confirmed' or o.payment_status not in ('paid','cash_on_site') then return; end if;
 if exists(select 1 from booking_email_outbox where order_id=o.id) then return; end if;
 update booking_orders set receipt_token_hash=p_token_hash where id=o.id;
 insert into booking_email_outbox(order_id,token_hash,snapshot) values(o.id,p_token_hash,jsonb_build_object(
 'order_id',o.id,'booking_code',o.booking_code,'origin',p_origin,'email',o.customer->>'email','name',o.customer->>'name','hotel',o.customer->>'hotel','booking_offers',o.customer->'bookingOffers',
 'program_name',o.program_name,'basket_items',o.basket_items,'starts_at',o.starts_at,'adults',o.adults,'children',o.children,'infants',o.infants,'total_cents',o.total_cents,'payment_status',o.payment_status,'transfer_zone',o.transfer_zone,'terms_version',o.terms_version,'cancellation_terms',o.cancellation_terms));
end $function$;

CREATE OR REPLACE FUNCTION public.booking_set_item_completion(p_order_id uuid, p_index integer, p_completed boolean)
 RETURNS TABLE(fulfillment_checked_items integer[], fulfillment_completed_at timestamp with time zone)
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  o public.booking_orders%rowtype;
  item_count integer;
  checked_items integer[];
begin
  select * into o from public.booking_orders where id = p_order_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if o.booking_status <> 'confirmed' or o.payment_status not in ('paid','cash_on_site') then
    raise exception 'CHANGE_NOT_ALLOWED';
  end if;
  -- The order snapshot preserves basket position, including identical programs
  -- on separate lines, and has one displayed line for legacy empty baskets.
  item_count := greatest(1, jsonb_array_length(o.basket_items));
  if p_index is null or p_index < 0 or p_index >= item_count or p_completed is null then
    raise exception 'CHANGE_NOT_ALLOWED';
  end if;
  checked_items := array_remove(o.fulfillment_checked_items, p_index);
  if p_completed then
    select coalesce(array_agg(n order by n), '{}') into checked_items
    from unnest(array_append(checked_items, p_index)) as t(n);
  end if;
  return query
    update public.booking_orders as b
    set fulfillment_checked_items = checked_items,
        fulfillment_completed_at = case when cardinality(checked_items) = item_count
          then coalesce(o.fulfillment_completed_at, now()) else null end
    where b.id = o.id
    returning b.fulfillment_checked_items, b.fulfillment_completed_at;
end;
$function$;

CREATE OR REPLACE FUNCTION public.booking_get_late_reminders(p_now timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  wall timestamp := p_now at time zone 'Africa/Cairo';
  target date;
  result jsonb;
begin
  -- Catch payments confirmed just before midnight on the first ticks of the
  -- departure day; never include a program whose given start already passed.
  if wall::time < time '01:00' then
    target := wall::date;
  elsif wall::time >= time '08:00' then
    target := wall::date + 1;
    if wall::time < time '09:00' and not exists (
      select 1 from public.booking_reminder_digests d where d.target_day=target and d.sent_at is not null
    ) then return '[]'::jsonb; end if;
  else
    return '[]'::jsonb;
  end if;

  with eligible as (
    select o.id, o.booking_code, (case when o.payment_status='cash_on_site' then o.created_at else o.provider_paid_at end) as provider_paid_at,
      i.n, i.v, case when jsonb_array_length(o.basket_items)<=1 then o.starts_at
        else (i.v->>'startsAt')::timestamptz end as departure
    from public.booking_orders o
    cross join lateral jsonb_array_elements(
      case when jsonb_array_length(o.basket_items)>0 then o.basket_items
        else jsonb_build_array(jsonb_build_object('programName',o.program_name,
          'adults',o.adults,'children',o.children,'infants',o.infants)) end
    ) with ordinality i(v,n)
    where o.booking_status='confirmed' and o.payment_status in ('paid','cash_on_site')
      and o.fulfillment_completed_at is null and not ((i.n-1)::int=any(o.fulfillment_checked_items))
      and (case when o.payment_status='cash_on_site' then o.created_at else o.provider_paid_at end) >= greatest(
        (target-1+time '08:00') at time zone 'Africa/Cairo',
        timestamptz '2026-12-07 14:05:00+00' -- initial rollout: no historical re-sends
      )
      and (case when o.payment_status='cash_on_site' then o.created_at else o.provider_paid_at end) < (target::timestamp at time zone 'Africa/Cairo')
      and (case when o.payment_status='cash_on_site' then o.created_at else o.provider_paid_at end) <= p_now
      and not exists (select 1 from public.booking_late_reminders x where x.order_id=o.id and x.target_day=target)
      and not exists (
        select 1 from public.booking_reminder_digests d
        cross join lateral jsonb_array_elements(d.programs) s(v)
        where d.target_day=target and d.sent_at is not null and s.v->>'booking'=o.booking_code
      )
  )
  insert into public.booking_late_reminders(order_id,target_day,programs,created_at)
  select id,target,jsonb_agg(jsonb_build_object('booking',booking_code,'program',v->>'programName',
    'time',to_char(departure at time zone 'Africa/Cairo','HH24:MI'),
    'people',(v->>'adults')::int+(v->>'children')::int+(v->>'infants')::int
  ) order by departure,n),p_now
  from eligible
  where (departure at time zone 'Africa/Cairo')::date=target
    and (departure>p_now or (departure at time zone 'Africa/Cairo')::time=time '00:00')
  group by id,provider_paid_at order by provider_paid_at,id limit 30
  on conflict (order_id,target_day) do nothing;

  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at,q.order_id),'[]'::jsonb) into result
  from (
    select d.order_id,d.target_day,d.programs,d.created_at,
      d.target_day=(d.created_at at time zone 'Africa/Cairo')::date as same_day
    from public.booking_late_reminders d
    join public.booking_orders o on o.id=d.order_id
    where d.target_day=target and d.sent_at is null and o.booking_status='confirmed'
      and o.payment_status in ('paid','cash_on_site') and o.fulfillment_completed_at is null
    order by d.created_at,d.order_id limit 6
  ) q;
  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.booking_get_or_create_reminder(p_target_day date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  snapshot jsonb;
  existing public.booking_reminder_digests%rowtype;
begin
  if p_target_day is distinct from (now() at time zone 'Africa/Cairo')::date + 1 then
    raise exception 'CHANGE_NOT_ALLOWED';
  end if;
  -- Freeze the confirmed selection for same-key retries. Never store client
  -- contact, hotel, room, financial data or provider/customer identifiers.
  with matching as (
    select o.booking_code, i.n, i.v,
      case when jsonb_array_length(o.basket_items) <= 1 then o.starts_at
        else (i.v->>'startsAt')::timestamptz end as departure
    from public.booking_orders o
    cross join lateral jsonb_array_elements(
      case when jsonb_array_length(o.basket_items)>0 then o.basket_items
        else jsonb_build_array(jsonb_build_object('startsAt',o.starts_at,'programName',o.program_name,
          'adults',o.adults,'children',o.children,'infants',o.infants))
      end
    ) with ordinality i(v,n)
    where o.booking_status='confirmed' and o.payment_status in ('paid','cash_on_site')
      and o.fulfillment_completed_at is null
      and o.starts_at < ((p_target_day+1)::timestamp at time zone 'Africa/Cairo')
      and not ((i.n-1)::int = any(o.fulfillment_checked_items))
  )
  select jsonb_agg(jsonb_build_object(
    'program',v->>'programName', 'booking',booking_code,
    'time',to_char(departure at time zone 'Africa/Cairo','HH24:MI'),
    'people',(v->>'adults')::int+(v->>'children')::int+(v->>'infants')::int
  ) order by departure,booking_code,n)
  into snapshot from matching
  where (departure at time zone 'Africa/Cairo')::date = p_target_day
    and not exists (select 1 from public.booking_reminder_digests where target_day=p_target_day);

  if snapshot is not null then
    insert into public.booking_reminder_digests (target_day,programs)
    values (p_target_day,snapshot) on conflict (target_day) do nothing;
  end if;
  select * into existing from public.booking_reminder_digests where target_day=p_target_day;
  if not found then return null; end if;
  return jsonb_build_object('programs',existing.programs,'sent_at',existing.sent_at);
end;
$function$;

commit;
