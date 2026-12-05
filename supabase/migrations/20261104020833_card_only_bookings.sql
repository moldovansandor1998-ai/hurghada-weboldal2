-- LOCAL REVIEW ONLY. Programs remain disabled until approved configuration.
-- Unlimited bookings: no capacity tables, inventory counters, or holds.
-- All application access is server-side service_role. No public table grants/policies.
begin;
create table public.booking_programs (
  id uuid primary key default gen_random_uuid(), slug text unique not null,
  name text not null, enabled boolean not null default false,
  adult_price_cents integer not null check(adult_price_cents > 0),
  child_price_cents integer check(child_price_cents >= 0), infant_price_cents integer check(infant_price_cents >= 0),
  child_label text, infant_label text, whop_product_id text,
  transfer_infants_count boolean not null default true,
  cancellation_terms text, terms_version text,
  operating_weekdays integer[] not null default '{}', departure_times text[] not null default '{}', booking_lead_minutes integer not null default 840 check(booking_lead_minutes>=840),
  check(operating_weekdays <@ array[0,1,2,3,4,5,6]),
  check(not enabled or coalesce((whop_product_id ~ '^prod_[A-Za-z0-9]+$' and length(cancellation_terms)>0 and length(terms_version)>0 and cardinality(operating_weekdays)>0 and cardinality(departure_times)>0),false))
);
create table public.booking_orders (
  id uuid primary key default gen_random_uuid(), idempotency_key uuid unique not null,
  request_hash text not null, status_token_hash text not null, receipt_token_hash text,
  booking_code text unique not null default ('HP-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
  program_id uuid not null references public.booking_programs, program_name text not null, starts_at timestamptz not null,
  whop_product_id text not null, adults integer not null check(adults>0), children integer not null check(children>=0), infants integer not null check(infants>=0),
  transfer_zone text not null, customer jsonb not null, total_cents integer not null check(total_cents>0),
  line_items jsonb not null, basket_items jsonb not null default '[]', terms_version text not null, cancellation_terms text not null, terms_accepted_at timestamptz not null default now(),
  supplier_cost_cents integer check(supplier_cost_cents >= 0),
  booking_status text not null default 'held' check(booking_status in ('held','confirmed','needs_review','cancelled')),
  payment_status text not null default 'pending' check(payment_status in ('pending','paid','failed','partially_refunded','refunded')),
  checkout_id text unique, variant_id text unique, checkout_url text, checkout_request jsonb,
  checkout_started_at timestamptz, checkout_disabled_at timestamptz,
  payment_id text unique, provider_updated_at timestamptz, provider_paid_at timestamptz, refunded_cents integer not null default 0,
  checkout_expires_at timestamptz not null default(now()+interval '20 minutes'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  client_hash text not null, accounting_synced_at timestamptz,reconciled_at timestamptz,reconciliation_cursor text,
  check(adults+children+infants<=10000)
);
create index booking_orders_program_idx on public.booking_orders(program_id);
create index booking_orders_client_idx on public.booking_orders(client_hash,created_at);
create table public.booking_payment_events (
  id text primary key, payment_id text, event_type text not null, account_id text not null,
  received_at timestamptz not null default now(), processed_at timestamptz,
  order_id uuid references public.booking_orders, error_code text,last_attempt_at timestamptz
);
create table public.booking_exceptions (
  id uuid primary key default gen_random_uuid(), order_id uuid references public.booking_orders,
  reason text not null, payment_id text, created_at timestamptz not null default now(), resolved_at timestamptz,
  unique nulls not distinct(order_id,reason,payment_id)
);
create table public.booking_payment_observations (
  payment_id text primary key, order_id uuid not null references public.booking_orders,
  state text not null, refunded_cents integer not null default 0, provider_updated_at timestamptz not null,
  observed_at timestamptz not null default now(),provider_settlement jsonb
);
alter table public.booking_programs enable row level security;
alter table public.booking_orders enable row level security;
alter table public.booking_payment_events enable row level security;
alter table public.booking_exceptions enable row level security;
alter table public.booking_payment_observations enable row level security;
revoke all on public.booking_programs, public.booking_orders, public.booking_payment_events, public.booking_exceptions, public.booking_payment_observations from public,anon,authenticated;
grant all on public.booking_programs, public.booking_orders, public.booking_payment_events, public.booking_exceptions, public.booking_payment_observations to service_role;

-- Only service_role can call these invoker functions; all prices are recomputed.
create function public.booking_validate_schedule(p_program_id uuid,p_date text,p_time text) returns timestamptz
language plpgsql security invoker set search_path=public,pg_temp as $$
declare p booking_programs; starts timestamptz; d date;
begin
  select * into p from booking_programs where id=p_program_id;
  if not found or not p.enabled then raise exception 'PROGRAM_UNAVAILABLE'; end if;
  if p_date !~ '^\d{4}-\d{2}-\d{2}$' or p_time !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'INVALID_DATE'; end if;
  d:=p_date::date;
  if not (extract(dow from d)::integer=any(p.operating_weekdays)) or not(p_time=any(p.departure_times)) then raise exception 'DATE_UNAVAILABLE'; end if;
  starts:=(d+p_time::time) at time zone 'Africa/Cairo';
  if to_char(starts at time zone 'Africa/Cairo','YYYY-MM-DD HH24:MI')<>p_date||' '||p_time then raise exception 'DATE_UNAVAILABLE'; end if;
  if starts<=now()+make_interval(mins=>greatest(p.booking_lead_minutes,case when p.slug='mahmya-island' or p.slug like '%-repulovel' then 4320 else 840 end)) then raise exception 'DATE_UNAVAILABLE'; end if;
  return starts;
end $$;
-- Coupon codes are single-use across card and manual redemptions.
create table public.booking_coupon_holds (
 code text primary key, order_id uuid not null references public.booking_orders,
 discount_cents integer not null check(discount_cents>0)
);
alter table public.booking_coupon_holds enable row level security;
revoke all on public.booking_coupon_holds from public,anon,authenticated;
grant all on public.booking_coupon_holds to service_role;
create function public.booking_coupon_discount(p_code text,p_subtotal integer) returns integer
language plpgsql security invoker set search_path=public,pg_temp as $$
declare v public.guest_vouchers; n public.newsletter_subscribers; cents integer;
begin
 if p_code is null or p_code='' then return 0; end if;
 if p_code !~ '^[A-Z0-9-]{4,48}$' then raise exception 'COUPON_UNAVAILABLE'; end if;
 select * into v from guest_vouchers where upper(trim(code))=p_code for update;
 if found then
   if v.status in ('redeemed','expired','invalidated') or v.expires_at<=now() then raise exception 'COUPON_UNAVAILABLE'; end if;
   cents:=round(v.value_eur*100);
 else
   select * into n from newsletter_subscribers where upper(trim(discount_code))=p_code for update;
   if not found or n.discount_redeemed_at is not null or n.discount_expires_at<=now() then raise exception 'COUPON_UNAVAILABLE'; end if;
   cents:=round(p_subtotal::numeric*coalesce(n.discount_percent,5)/100);
 end if;
 if cents is null or cents<=0 or cents>=p_subtotal then raise exception 'COUPON_UNAVAILABLE'; end if;
 return cents;
end $$;
revoke all on function public.booking_coupon_discount(text,integer) from public,anon,authenticated;
grant execute on function public.booking_coupon_discount(text,integer) to service_role;
-- Called for manual voucher writes too so a live card checkout cannot race cash redemption.
create function public.booking_block_manual_coupon() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare key text; active_order uuid;
begin
 if tg_table_name='guest_vouchers' then
   if old.status='redeemed' or new.status<>'redeemed' then return new; end if;
   key:=upper(trim(old.code));
 else
   if old.discount_redeemed_at is not null or new.discount_redeemed_at is null then return new; end if;
   key:=upper(trim(old.discount_code));
 end if;
 select h.order_id into active_order from booking_coupon_holds h join booking_orders o on o.id=h.order_id
 where h.code=key and not(o.checkout_started_at is null and o.checkout_expires_at<=now())
 and not(o.checkout_disabled_at is not null and o.payment_status in ('pending','failed','refunded'));
 if found and coalesce(current_setting('role',true),'')<>'service_role' then raise exception 'coupon held for card booking'; end if;
 return new;
end $$;
revoke all on function public.booking_block_manual_coupon() from public,anon,authenticated;
create trigger booking_manual_guest_coupon before update of status on public.guest_vouchers for each row execute function public.booking_block_manual_coupon();
create trigger booking_manual_news_coupon before update of discount_redeemed_at on public.newsletter_subscribers for each row execute function public.booking_block_manual_coupon();

-- A 3+1 offer applies once to the shared group of four distinct departures.
-- Eligible seats are inferred from the booked counts, never from traveller names.
create function public.booking_basket_offer(p_items jsonb) returns jsonb
language sql immutable security invoker set search_path=public,pg_temp as $$
with trips as (
 select n, (v->>'adultPriceCents')::int ap, (v->>'childPriceCents')::int cp, (v->>'infantPriceCents')::int ip,
 (v->>'adults')::int a,(v->>'children')::int c,(v->>'infants')::int i
 from jsonb_array_elements(p_items) with ordinality x(v,n)
), groups as (
 select x.n x,y.n y,z.n z,w.n w,
 least(x.a+x.c+x.i,y.a+y.c+y.i,z.a+z.c+z.i,w.a+w.c+w.i) people,
 least(x.a,y.a,z.a,w.a) sa,least(x.c,y.c,z.c,w.c) sc,least(x.i,y.i,z.i,w.i) si
 from trips x join trips y on y.n>x.n join trips z on z.n>y.n join trips w on w.n>z.n
), savings as (
 select g.*, t.n free_line,
   (g.sa*t.ap+g.sc*t.cp+g.si*t.ip+
    coalesce((select sum(price*take)::int from (
       select price, greatest(least(qty,g.people-g.sa-g.sc-g.si-coalesce(sum(qty) over(order by price,kind rows between unbounded preceding and 1 preceding),0)),0)::int take
       from (values (t.ap,t.a-g.sa,1),(t.cp,t.c-g.sc,2),(t.ip,t.i-g.si,3)) v(price,qty,kind)
    ) residual),0))::integer cents
 from groups g join trips t on t.n in (g.x,g.y,g.z,g.w)
)
, cheapest_per_group as (select distinct on (x,y,z,w) * from savings order by x,y,z,w,cents asc,free_line asc)
, choice as (select * from cheapest_per_group order by people desc,cents desc,x,y,z,w limit 1)
select jsonb_build_object('discountCents',coalesce((select cents from choice),0),'eligiblePeople',coalesce((select people from choice),0),
'freeLine', (select free_line from choice),'airportTransfer',(select count(*)>=4 and coalesce(max(a+c+i),0)>=5 from trips))
$$;
revoke all on function public.booking_basket_offer(jsonb) from public,anon,authenticated;
grant execute on function public.booking_basket_offer(jsonb) to service_role;

create function public.booking_reserve(p_request jsonb,p_request_hash text,p_token_hash text,p_client_hash text)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare o booking_orders; p booking_programs; q booking_programs; starts timestamptz; earliest timestamptz; cutoff timestamptz;
 a integer; c integer; i integer; people integer; transfer_people integer; transfer integer; total bigint:=0; subtotal bigint:=0; line_total bigint;
 lines jsonb:='[]'; details jsonb:='[]'; selections jsonb; item jsonb; item_starts timestamptz; item_cutoff timestamptz;
 coupon text; discount integer:=0; names text:=''; promotion jsonb; promo_cents integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_request->>'idempotencyKey',0));
  select * into o from booking_orders where idempotency_key=(p_request->>'idempotencyKey')::uuid;
  if found then
    if o.request_hash<>p_request_hash or o.status_token_hash<>p_token_hash then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
    return to_jsonb(o);
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_client_hash,1));
  if (select count(*) from booking_orders where client_hash=p_client_hash and created_at>now()-interval '1 hour')>=20 then raise exception 'RATE_LIMIT'; end if;
  select * into p from booking_programs where id=(p_request->>'programId')::uuid;
  if not found or not p.enabled then raise exception 'PROGRAM_UNAVAILABLE'; end if;
  if p_request->>'termsVersion'<>p.terms_version or p_request->>'termsAccepted'<>'true' then raise exception 'TERMS_CHANGED'; end if;
  if coalesce(p_request->>'transferZone','') not in ('hurghada','makadi','sahl_hasheesh','safaga','el_gouna','needs_review') then raise exception 'INVALID_ZONE'; end if;
  selections:=jsonb_build_array(p_request)||coalesce(p_request->'additionalSelections','[]');
  if jsonb_typeof(selections)<>'array' or jsonb_array_length(selections)>8 then raise exception 'INVALID_COUNTS'; end if;
  -- Deterministic lock order prevents opposite-order carts from deadlocking.
  perform id from booking_programs where id in (select (v->>'programId')::uuid from jsonb_array_elements(selections) v) order by id for share;
  select * into p from booking_programs where id=(p_request->>'programId')::uuid;
  for item in select value from jsonb_array_elements(selections) loop
    select * into q from booking_programs where id=(item->>'programId')::uuid;
    if not found or not q.enabled or q.slug like '%-repulovel' then raise exception 'PROGRAM_UNAVAILABLE'; end if;
    if item->>'termsVersion' is distinct from q.terms_version then raise exception 'TERMS_CHANGED'; end if;
    item_starts:=booking_validate_schedule(q.id,item->>'excursionDate',item->>'departureTime');
    if exists(select 1 from jsonb_array_elements(details) d where d->>'programId'=q.id::text and (d->>'startsAt')::timestamptz=item_starts) then raise exception 'DATE_UNAVAILABLE'; end if;
    item_cutoff:=item_starts-make_interval(mins=>greatest(q.booking_lead_minutes,case when q.slug='mahmya-island' or q.slug like '%-repulovel' then 4320 else 840 end));
    earliest:=least(earliest,item_starts); cutoff:=least(cutoff,item_cutoff);
    a:=(item->>'adults')::integer;c:=(item->>'children')::integer;i:=(item->>'infants')::integer;people:=a+c+i;
    if a<1 or c<0 or i<0 or people>10000 then raise exception 'INVALID_COUNTS'; end if;
    if (c>0 and q.child_price_cents is null) or (i>0 and q.infant_price_cents is null) then raise exception 'RATE_UNAVAILABLE'; end if;
    transfer_people:=a+c+case when q.transfer_infants_count then i else 0 end;
    transfer:=case when p_request->>'transferZone' in ('hurghada','needs_review') then 0 when transfer_people<=4 then 1000 when transfer_people<=6 then 1500 else 2500 end;
    line_total:=a::bigint*q.adult_price_cents+c::bigint*coalesce(q.child_price_cents,0)+i::bigint*coalesce(q.infant_price_cents,0);
    subtotal:=subtotal+line_total; total:=total+line_total+transfer;
    if total>1000000000 then raise exception 'INVALID_COUNTS'; end if;
    details:=details||jsonb_build_array(jsonb_build_object('programId',q.id,'programName',q.name,'startsAt',item_starts,'adults',a,'children',c,'infants',i,'programCents',line_total,'adultPriceCents',q.adult_price_cents,'childPriceCents',coalesce(q.child_price_cents,0),'infantPriceCents',coalesce(q.infant_price_cents,0),'transferCents',transfer,'terms',q.cancellation_terms,'termsVersion',q.terms_version));
    lines:=lines||jsonb_build_array(jsonb_build_object('label',q.name,'amountCents',line_total),jsonb_build_object('label','Szállodai transzfer','amountCents',transfer));
    names:=concat_ws(' + ',nullif(names,''),q.name);
  end loop;
  promotion:=booking_basket_offer(details);
  promo_cents:=(promotion->>'discountCents')::integer;
  if promo_cents>0 then
    total:=total-promo_cents; subtotal:=subtotal-promo_cents;
    lines:=lines||jsonb_build_array(jsonb_build_object('label','3+1 kedvezmény','amountCents',-promo_cents));
  end if;
  coupon:=nullif(p_request->>'couponCode','');
  if coupon is not null then
    discount:=booking_coupon_discount(coupon,subtotal::integer);
    delete from booking_coupon_holds h using booking_orders b where h.code=coupon and b.id=h.order_id and
      ((b.checkout_started_at is null and b.checkout_expires_at<=now()) or
       (b.checkout_disabled_at is not null and b.payment_status in ('pending','failed','refunded')));
    if exists(select 1 from booking_coupon_holds where code=coupon) then raise exception 'COUPON_UNAVAILABLE'; end if;
    total:=total-discount; lines:=lines||jsonb_build_array(jsonb_build_object('label','Kuponkedvezmény','amountCents',-discount));
  end if;
  if total<>(p_request->>'expectedTotalCents')::integer then raise exception 'PRICE_CHANGED'; end if;
  insert into booking_orders(idempotency_key,request_hash,status_token_hash,program_id,program_name,starts_at,whop_product_id,adults,children,infants,transfer_zone,customer,total_cents,line_items,terms_version,cancellation_terms,client_hash,checkout_expires_at,basket_items)
  values((p_request->>'idempotencyKey')::uuid,p_request_hash,p_token_hash,p.id,left(names,200),earliest,p.whop_product_id,(p_request->>'adults')::integer,(p_request->>'children')::integer,(p_request->>'infants')::integer,p_request->>'transferZone',(p_request->'customer')||jsonb_build_object('bookingOffers',promotion),total,lines,p.terms_version,p.cancellation_terms,p_client_hash,least(now()+interval '20 minutes',cutoff),details) returning * into o;
  if coupon is not null then insert into booking_coupon_holds(code,order_id,discount_cents) values(coupon,o.id,discount); end if;
  return to_jsonb(o);
end $$;
create table public.booking_changes (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.booking_orders,
 old_starts_at timestamptz not null,new_starts_at timestamptz not null,created_at timestamptz not null default now()
);
alter table public.booking_changes enable row level security;
revoke all on public.booking_changes from public,anon,authenticated;
grant all on public.booking_changes to service_role;
create function public.booking_reschedule(p_order_id uuid,p_token_hash text,p_date text,p_time text) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare o booking_orders; starts timestamptz;
begin
 select * into o from booking_orders where id=p_order_id for update;
 if not found or o.status_token_hash<>p_token_hash and coalesce(o.receipt_token_hash,'')<>p_token_hash then raise exception 'NOT_FOUND'; end if;
 if jsonb_array_length(o.basket_items)>1 or o.booking_status<>'confirmed' or o.payment_status<>'paid' or o.starts_at<now()+interval '24 hours' then raise exception 'CHANGE_NOT_ALLOWED'; end if;
 starts:=booking_validate_schedule(o.program_id,p_date,p_time);
 insert into booking_changes(order_id,old_starts_at,new_starts_at) values(o.id,o.starts_at,starts);
 update booking_orders set starts_at=starts,updated_at=now() where id=o.id returning * into o;
 -- Do not alter accounting until the operator has reconciled supplier cost.
 update excursion_bookings set excursion_date=(starts at time zone 'Africa/Cairo')::date where source_key='online:'||o.id::text;
 return to_jsonb(o);
end $$;

-- Persist the exact outbound provider payload BEFORE the HTTP call, so retries do
-- not drift after a deployment/config edit. Never replay after provider's 24h TTL.
create function public.booking_start_checkout(p_order_id uuid,p_body jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare o booking_orders;
begin
  select * into o from booking_orders where id=p_order_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if o.checkout_started_at is null and (o.checkout_expires_at<=now() or o.booking_status='cancelled') then raise exception 'CHECKOUT_EXPIRED'; end if;
  if o.checkout_request is null then
    update booking_orders set checkout_request=p_body,checkout_started_at=now(),updated_at=now() where id=o.id returning * into o;
  end if;
  return to_jsonb(o);
end $$;

create function public.booking_attach_checkout(p_order_id uuid,p_checkout_id text,p_variant_id text,p_url text) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare o booking_orders;
begin
  select * into o from booking_orders where id=p_order_id for update;
  if o.checkout_id is not null and o.checkout_id<>p_checkout_id then raise exception 'CHECKOUT_CONFLICT'; end if;
  update booking_orders set checkout_id=p_checkout_id,variant_id=p_variant_id,checkout_url=p_url,updated_at=now() where id=p_order_id returning * into o;
  return to_jsonb(o);
end $$;

-- Only fully verified provider observations enter this transaction. Duplicate and
-- out-of-order events cannot downgrade paid/refunded states or duplicate bookings.
create function public.booking_apply_payment(p_order_id uuid,p_payment_id text,p_state text,p_refunded integer,p_provider_updated_at timestamptz,p_review boolean,p_event_id text default null)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare o booking_orders; old booking_payment_observations; bstate text; coupon text; redeemed_count integer;
begin
  select * into o from booking_orders where id=p_order_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into old from booking_payment_observations where payment_id=p_payment_id;
  if found and old.order_id<>o.id then raise exception 'PAYMENT_CONFLICT'; end if;
  if found and old.provider_updated_at>p_provider_updated_at then
    update booking_payment_events set processed_at=now(),order_id=o.id where id=p_event_id;
    return to_jsonb(o);
  end if;
  insert into booking_payment_observations(payment_id,order_id,state,refunded_cents,provider_updated_at) values(p_payment_id,o.id,p_state,p_refunded,p_provider_updated_at)
  on conflict(payment_id) do update set state=excluded.state,refunded_cents=greatest(booking_payment_observations.refunded_cents,excluded.refunded_cents),provider_updated_at=excluded.provider_updated_at,observed_at=now();
  if o.payment_id is not null and o.payment_id<>p_payment_id and p_state in ('paid','refunded','partially_refunded') then
    insert into booking_exceptions(order_id,reason,payment_id) values(o.id,'DUPLICATE_PAYMENT_REFUND_REVIEW',p_payment_id) on conflict do nothing;
    update booking_orders set booking_status='needs_review',updated_at=now() where id=o.id;
  elsif o.payment_id is null or o.payment_id=p_payment_id then
    -- A failed attempt must not prevent a later successful payment on the same checkout.
    if p_state in ('paid','partially_refunded','refunded') then
      bstate:=case when p_review or o.starts_at<=now() or p_state<>'paid' or exists(select 1 from booking_exceptions where order_id=o.id and resolved_at is null and reason in ('DUPLICATE_PAYMENT_REFUND_REVIEW','PAYMENT_VERIFICATION_MISMATCH','REFUND_REVIEW','PAYMENT_DISPUTE_REVIEW','COUPON_REDEMPTION_REVIEW')) then 'needs_review' else 'confirmed' end;
      if o.payment_status='refunded' or o.refunded_cents>p_refunded then
        update booking_payment_events set processed_at=now(),order_id=o.id where id=p_event_id;
        return to_jsonb(o);
      end if;
      if bstate='confirmed' and o.payment_status<>'paid' and exists(select 1 from jsonb_array_elements(o.line_items) l where l->>'label'='Kuponkedvezmény') then
        select h.code into coupon from booking_coupon_holds h where h.order_id=o.id;
        if coupon is null then bstate:='needs_review';
        else
          update guest_vouchers set status='redeemed',redeemed_at=now(),redeemed_note=o.booking_code
            where upper(trim(code))=coupon and status not in ('redeemed','expired','invalidated');
          get diagnostics redeemed_count = row_count;
          if redeemed_count=0 then
            update newsletter_subscribers set discount_redeemed_at=now(),discount_redeemed_note=o.booking_code,updated_at=now()
              where upper(trim(discount_code))=coupon and discount_redeemed_at is null;
            get diagnostics redeemed_count = row_count;
          end if;
          if redeemed_count<>1 then bstate:='needs_review'; end if;
        end if;
        if bstate='needs_review' then insert into booking_exceptions(order_id,reason,payment_id)
          values(o.id,'COUPON_REDEMPTION_REVIEW',p_payment_id) on conflict do nothing; end if;
      end if;
      update booking_orders set payment_id=p_payment_id,payment_status=p_state,booking_status=bstate,refunded_cents=p_refunded,provider_updated_at=p_provider_updated_at,updated_at=now() where id=o.id;
      if o.accounting_synced_at is not null then update excursion_bookings set revenue_eur=(o.total_cents-p_refunded)::numeric/100 where source_key='online:'||o.id::text; end if;
      if bstate='needs_review' then insert into booking_exceptions(order_id,reason,payment_id) values(o.id,case when p_state<>'paid' then 'REFUND_REVIEW' when p_review then 'PAYMENT_DISPUTE_REVIEW' else 'LATE_PAYMENT_REVIEW' end,p_payment_id) on conflict do nothing; end if;
    elsif o.payment_status not in ('paid','partially_refunded','refunded') then
      update booking_orders set payment_status=p_state,provider_updated_at=p_provider_updated_at,updated_at=now() where id=o.id;
    end if;
  end if;
  update booking_payment_events set processed_at=now(),order_id=o.id,error_code=null where id=p_event_id;
  select * into o from booking_orders where id=p_order_id;
  return to_jsonb(o);
end $$;

revoke all on function public.booking_reserve(jsonb,text,text,text),public.booking_validate_schedule(uuid,text,text),public.booking_reschedule(uuid,text,text,text),public.booking_start_checkout(uuid,jsonb),public.booking_attach_checkout(uuid,text,text,text),public.booking_apply_payment(uuid,text,text,integer,timestamptz,boolean,text) from public,anon,authenticated;
grant execute on function public.booking_reserve(jsonb,text,text,text),public.booking_validate_schedule(uuid,text,text),public.booking_reschedule(uuid,text,text,text),public.booking_start_checkout(uuid,jsonb),public.booking_attach_checkout(uuid,text,text,text),public.booking_apply_payment(uuid,text,text,integer,timestamptz,boolean,text) to service_role;
-- Legacy accounting is written only with verified gross revenue AND actual cost.
-- Unknown cost stays NULL in booking_orders, never a fabricated zero profit.
create function public.booking_set_supplier_cost(p_order_id uuid,p_cost integer) returns void
language plpgsql security invoker set search_path=public,pg_temp as $$
declare o booking_orders;
begin
 select * into o from booking_orders where id=p_order_id for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 if p_cost<0 or p_cost>10000000 then raise exception 'INVALID_COST'; end if;
 if jsonb_array_length(o.basket_items)>1 then raise exception 'BASKET_ACCOUNTING_REVIEW'; end if;
 if o.payment_status<>'paid' or o.booking_status<>'confirmed' or o.payment_id is null then raise exception 'PAYMENT_NOT_CONFIRMED'; end if;
 insert into excursion_bookings(source_key,booking_code,excursion_date,program_name,hotel_name,room_number,guest_names,phone,adults,children,infants,payment_method,revenue_eur,supplier_cost_eur,status)
 values('online:'||o.id::text,o.booking_code,(o.starts_at at time zone 'Africa/Cairo')::date,o.program_name,o.customer->>'hotel',o.customer->>'room',o.customer->>'name',o.customer->>'phone',o.adults,o.children,o.infants,'card',o.total_cents::numeric/100,p_cost::numeric/100,'planned')
 on conflict(source_key) do update set supplier_cost_eur=excluded.supplier_cost_eur;
 update booking_orders set supplier_cost_cents=p_cost,accounting_synced_at=now() where id=o.id;
end $$;
revoke all on function public.booking_set_supplier_cost(uuid,integer) from public,anon,authenticated;
grant execute on function public.booking_set_supplier_cost(uuid,integer) to service_role;
create table public.booking_email_outbox (
 order_id uuid primary key references public.booking_orders, snapshot jsonb not null, token_hash text not null,message_payload jsonb,
 state text not null default 'pending' check(state in ('pending','sending','sent','needs_review')),
 first_attempt_at timestamptz,lease_until timestamptz,attempts integer not null default 0,provider_id text,sent_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.booking_email_outbox enable row level security;
revoke all on public.booking_email_outbox from public,anon,authenticated;
grant all on public.booking_email_outbox to service_role;
create function public.booking_enqueue_confirmation(p_order_id uuid,p_token_hash text,p_origin text) returns void
language plpgsql security invoker set search_path=public,pg_temp as $$
declare o booking_orders;
begin
 select * into o from booking_orders where id=p_order_id for update;
 if o.booking_status<>'confirmed' or o.payment_status<>'paid' then return; end if;
 if exists(select 1 from booking_email_outbox where order_id=o.id) then return; end if;
 update booking_orders set receipt_token_hash=p_token_hash where id=o.id;
 insert into booking_email_outbox(order_id,token_hash,snapshot) values(o.id,p_token_hash,jsonb_build_object(
 'order_id',o.id,'booking_code',o.booking_code,'origin',p_origin,'email',o.customer->>'email','name',o.customer->>'name','hotel',o.customer->>'hotel','booking_offers',o.customer->'bookingOffers',
 'program_name',o.program_name,'basket_items',o.basket_items,'starts_at',o.starts_at,'adults',o.adults,'children',o.children,'infants',o.infants,'total_cents',o.total_cents,'terms_version',o.terms_version,'cancellation_terms',o.cancellation_terms));
end $$;
create function public.booking_claim_email(p_order_id uuid) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare e booking_email_outbox;
begin
 select * into e from booking_email_outbox where order_id=p_order_id for update;
 if not found or e.state in ('sent','needs_review') or e.lease_until>now() then return null; end if;
 if e.first_attempt_at<now()-interval '23 hours' then
  update booking_email_outbox set state='needs_review' where order_id=p_order_id;
  insert into booking_exceptions(order_id,reason) values(p_order_id,'EMAIL_DELIVERY_UNKNOWN_REVIEW');
  return null;
 end if;
 update booking_email_outbox set state='sending',lease_until=now()+interval '2 minutes',first_attempt_at=coalesce(first_attempt_at,now()),attempts=attempts+1 where order_id=p_order_id returning * into e;
 return to_jsonb(e);
end $$;
revoke all on function public.booking_enqueue_confirmation(uuid,text,text),public.booking_claim_email(uuid) from public,anon,authenticated;
grant execute on function public.booking_enqueue_confirmation(uuid,text,text),public.booking_claim_email(uuid) to service_role;
create function public.booking_expire_unstarted(p_order_id uuid) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare o booking_orders;
begin
 select * into o from booking_orders where id=p_order_id for update;
 if o.checkout_started_at is null and o.checkout_expires_at<=now() then
  update booking_orders set booking_status='cancelled',payment_status='failed',updated_at=now() where id=o.id returning * into o;
 end if;
 return to_jsonb(o);
end $$;
revoke all on function public.booking_expire_unstarted(uuid) from public,anon,authenticated;
grant execute on function public.booking_expire_unstarted(uuid) to service_role;
create function public.booking_freeze_email_payload(p_order_id uuid,p_payload jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp as $$
declare e booking_email_outbox;
begin
 select * into e from booking_email_outbox where order_id=p_order_id for update;
 if e.message_payload is null then
  update booking_email_outbox set message_payload=p_payload where order_id=p_order_id returning * into e;
 end if;
 return e.message_payload;
end $$;
revoke all on function public.booking_freeze_email_payload(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.booking_freeze_email_payload(uuid,jsonb) to service_role;
commit;
