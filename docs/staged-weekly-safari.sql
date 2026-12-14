-- Staged only: keep the feature flag OFF until checkout has passed validation.
begin;
alter table public.booking_orders add column weekly_safari_date date;
create unique index booking_weekly_safari_one_place
  on public.booking_orders (weekly_safari_date) where weekly_safari_date is not null;
alter table public.booking_orders drop constraint booking_orders_total_cents_check;
alter table public.booking_orders add constraint booking_orders_total_cents_check
  check (total_cents > 0 or (total_cents = 0 and weekly_safari_date is not null));
alter table public.booking_orders add constraint booking_weekly_safari_single_adult
  check (weekly_safari_date is null or (adults = 1 and children = 0 and infants = 0));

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
  if zone is distinct from 'hurghada' or p_request->>'expectedTotalCents' is distinct from '0' then
    -- No chargeable order until the new provider path can authorize without capture.
    return jsonb_build_object('error','TRANSFER_PAYMENT_UNAVAILABLE');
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
    0,jsonb_build_array(jsonb_build_object('label','Heti ajándék Super Safari','amountCents',0)),
    program.terms_version,program.cancellation_terms,p_client_hash,
    departure,cutoff,'confirmed','paid'
  ) returning * into result;
  return jsonb_build_object('order',to_jsonb(result));
end;
$$;
revoke all on function public.booking_reserve_weekly_safari(jsonb,text,text,text) from public,anon,authenticated;
grant execute on function public.booking_reserve_weekly_safari(jsonb,text,text,text) to service_role;
commit;
