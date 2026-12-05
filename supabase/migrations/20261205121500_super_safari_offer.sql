-- Versioned RPCs allow this migration to land before the matching application
-- release, without changing old quotes, reservations or existing payment links.
-- Only three DISTINCT other paid programmes qualify a Safari seat. We infer
-- shared passengers per age category; free fares cannot qualify or be redeemed.
create function public.booking_basket_offer_v2(p_items jsonb) returns jsonb
language sql immutable security invoker set search_path=public,pg_temp as $$
with trips as (
 select n, v->>'slug' as slug,
   coalesce((v->>'adults')::int,0) a,coalesce((v->>'children')::int,0) c,coalesce((v->>'infants')::int,0) i,
   coalesce((v->>'adultPriceCents')::int,0) ap,coalesce((v->>'childPriceCents')::int,0) cp,coalesce((v->>'infantPriceCents')::int,0) ip
 from jsonb_array_elements(p_items) with ordinality x(v,n)
), paid_fares as (
 select t.n,t.slug,f.age,f.qty,f.price
 from trips t cross join lateral (values (1,t.a,t.ap),(2,t.c,t.cp),(3,t.i,t.ip)) f(age,qty,price)
 where f.qty>0 and f.price>0
), by_program as (
 select age,slug,max(qty) qty from paid_fares where slug<>'super-safari' group by age,slug
), ranked as (
 select age,qty,row_number() over(partition by age order by qty desc,slug) as r from by_program
), safari as (
 select f.n,f.age,f.price,
   greatest(0,least(f.qty,r.qty-coalesce(sum(f.qty) over(partition by f.age order by f.n rows between unbounded preceding and 1 preceding),0)))::int as free
 from paid_fares f join ranked r on r.age=f.age and r.r=3 where f.slug='super-safari'
)
select jsonb_build_object(
 'offerCode','super-safari-v1',
 'discountCents',coalesce((select sum(free::bigint*price) from safari),0),
 'eligiblePeople',coalesce((select sum(free) from safari),0),
 'freeLine',(select min(n) from safari where free>0),
 'airportTransfer',(select count(*)>=4 and coalesce(max(a+c+i),0)>=5 from trips)
)
$$;
revoke all on function public.booking_basket_offer_v2(jsonb) from public,anon,authenticated;
grant execute on function public.booking_basket_offer_v2(jsonb) to service_role;

create function public.booking_reserve_v2(p_request jsonb,p_request_hash text,p_token_hash text,p_client_hash text)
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
    if not found or not q.enabled or q.whop_product_id is null
      or (q.slug like '%-repulovel' and q.slug not in ('luxor-repulovel','abu-szimbel-repulovel')) then raise exception 'PROGRAM_UNAVAILABLE'; end if;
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
    details:=details||jsonb_build_array(jsonb_build_object('programId',q.id,'slug',q.slug,'programName',q.name,'startsAt',item_starts,'adults',a,'children',c,'infants',i,'programCents',line_total,'adultPriceCents',q.adult_price_cents,'childPriceCents',coalesce(q.child_price_cents,0),'infantPriceCents',coalesce(q.infant_price_cents,0),'transferCents',transfer,'terms',q.cancellation_terms,'termsVersion',q.terms_version));
    lines:=lines||jsonb_build_array(jsonb_build_object('label',q.name,'amountCents',line_total),jsonb_build_object('label','Szállodai transzfer','amountCents',transfer));
    names:=concat_ws(' + ',nullif(names,''),q.name);
  end loop;
  promotion:=booking_basket_offer_v2(details);
  promo_cents:=(promotion->>'discountCents')::integer;
  if promo_cents>0 then
    total:=total-promo_cents; subtotal:=subtotal-promo_cents;
    lines:=lines||jsonb_build_array(jsonb_build_object('label','Ajándék Super Safari','amountCents',-promo_cents));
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

revoke all on function public.booking_reserve_v2(jsonb,text,text,text) from public,anon,authenticated;
grant execute on function public.booking_reserve_v2(jsonb,text,text,text) to service_role;
