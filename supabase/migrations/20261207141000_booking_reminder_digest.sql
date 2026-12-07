create table public.booking_reminder_digests (
  target_day date primary key,
  programs jsonb not null check (jsonb_typeof(programs) = 'array' and jsonb_array_length(programs) > 0),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  provider_id text
);
alter table public.booking_reminder_digests enable row level security;
revoke all on public.booking_reminder_digests from public, anon, authenticated;
grant select, insert, update on public.booking_reminder_digests to service_role;

create function public.booking_get_or_create_reminder(p_target_day date)
returns jsonb language plpgsql set search_path = pg_catalog, public as $$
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
    where o.booking_status='confirmed' and o.payment_status='paid'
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
$$;
revoke all on function public.booking_get_or_create_reminder(date) from public, anon, authenticated;
grant execute on function public.booking_get_or_create_reminder(date) to service_role;
