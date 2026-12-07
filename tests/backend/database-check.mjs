// Offline Postgres-compatible integration test. Usage:
// PGLITE_PATH=/path/to/node_modules/@electric-sql/pglite/dist/index.js node tests/backend/database-check.mjs
// No connection to the live Supabase project is made.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const { PGlite } = await import(
  process.env.PGLITE_PATH || "@electric-sql/pglite"
);
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
create table guest_vouchers (id uuid primary key default gen_random_uuid(), code text unique, status text, expires_at timestamptz, value_eur numeric, redeemed_at timestamptz, redeemed_note text);
create table newsletter_subscribers (discount_code text unique, discount_expires_at timestamptz, discount_percent integer, discount_redeemed_at timestamptz, discount_redeemed_note text, updated_at timestamptz);
grant select,update on guest_vouchers,newsletter_subscribers to service_role;
create table excursion_bookings(id uuid primary key default gen_random_uuid(),source_key text unique,booking_code text,excursion_date date not null,program_name text,hotel_name text,room_number text,guest_names text,phone text,adults int,children int,infants int,payment_method text,revenue_eur numeric,supplier_cost_eur numeric,status text);`);
await db.exec(
  await readFile(
    new URL(
      "../../supabase/migrations/20261104020833_card_only_bookings.sql",
      import.meta.url
    ),
    "utf8"
  )
);
await db.exec(await readFile(new URL(
  "../../supabase/migrations/20261205114500_private_charter_packages.sql", import.meta.url
), "utf8"));
await db.exec(await readFile(new URL(
  "../../supabase/migrations/20261205121500_super_safari_offer.sql", import.meta.url
), "utf8"));
await db.exec(await readFile(new URL(
  "../../supabase/migrations/20261207133800_booking_program_completion.sql", import.meta.url
), "utf8"));
await db.exec(await readFile(new URL(
  "../../supabase/migrations/20261207141000_booking_reminder_digest.sql", import.meta.url
), "utf8"));
await db.exec(await readFile(new URL(
  "../../supabase/migrations/20261207141500_booking_late_reminders.sql", import.meta.url
), "utf8"));
const query = (sql, p = []) => db.query(sql, p);
const program = (
  await query(
    `insert into booking_programs(slug,name,enabled,adult_price_cents,child_price_cents,infant_price_cents,whop_product_id,terms_version,cancellation_terms,operating_weekdays,departure_times) values('test','Test',true,8500,6000,0,'prod_test','v1','Test terms',array[1,3,5],array['08:00']) returning id`
  )
).rows[0].id;
// Pick next Monday at least 7 days away, so tests do not depend on wall-clock date.
const day = new Date();
day.setUTCDate(day.getUTCDate() + 14);
while (day.getUTCDay() !== 1) day.setUTCDate(day.getUTCDate() + 1);
const date = day.toISOString().slice(0, 10);
const input = {
  programId: program,
  excursionDate: date,
  departureTime: "08:00",
  adults: 2,
  children: 1,
  infants: 1,
  transferZone: "hurghada",
  termsVersion: "v1",
  termsAccepted: true,
  expectedTotalCents: 23000,
  customer: {
    name: "Guest",
    email: "guest@example.com",
    phone: "+36123456789",
    hotel: "Hotel",
    room: "101",
  },
  idempotencyKey: "11111111-1111-4111-8111-111111111111",
};
const reserve = async (req = input, h = "h") =>
  (
    await query("select booking_reserve($1::jsonb,$2,$3,$4) as o", [
      JSON.stringify(req),
      h,
      "tokenhash",
      "clienthash",
    ])
  ).rows[0].o;
await query("insert into guest_vouchers(code,status,expires_at,value_eur) values('DEMO10','issued',now()+interval '1 year',10),('OLD10','issued',now()-interval '1 day',10)");
await query("insert into newsletter_subscribers(discount_code,discount_expires_at,discount_percent) values('NEWS05',now()+interval '1 year',5)");
assert.equal((await query("select booking_coupon_discount('DEMO10',23000) d")).rows[0].d,1000);
assert.equal((await query("select booking_coupon_discount('NEWS05',23000) d")).rows[0].d,1150);
await assert.rejects(query("select booking_coupon_discount('OLD10',23000)"),/COUPON_UNAVAILABLE/);
const parallel = await Promise.all(Array.from({ length: 8 }, () => reserve()));
assert.equal(
  new Set(parallel.map(o => o.id)).size,
  1,
  "concurrent idempotency keys produce one order"
);
const order = await reserve();
assert.equal(order.total_cents, 23000);
assert.equal(order.booking_status, "held");
assert.equal((await reserve()).id, order.id);
assert.equal(
  (await query("select count(*)::int as n from booking_orders")).rows[0].n,
  1
);
await assert.rejects(reserve(input, "different"), /IDEMPOTENCY_CONFLICT/);
await assert.rejects(
  reserve({
    ...input,
    idempotencyKey: "22222222-2222-4222-8222-222222222222",
    expectedTotalCents: 1,
  }),
  /PRICE_CHANGED/
);
await assert.rejects(
  reserve({
    ...input,
    idempotencyKey: "22222222-2222-4222-8222-222222222222",
    departureTime: "14:00",
  }),
  /DATE_UNAVAILABLE/
);
const tuesday = new Date(day);
tuesday.setUTCDate(tuesday.getUTCDate() + 1);
await assert.rejects(
  reserve({
    ...input,
    idempotencyKey: "22222222-2222-4222-8222-222222222222",
    excursionDate: tuesday.toISOString().slice(0, 10),
  }),
  /DATE_UNAVAILABLE/
);
const apply = async (
  payment,
  state,
  refund = 0,
  time = "2026-11-04T02:00:00Z"
) =>
  (
    await query(
      "select booking_apply_payment($1,$2,$3,$4,$5,false,null) as o",
      [order.id, payment, state, refund, time]
    )
  ).rows[0].o;
assert.equal((await apply("pay_1", "paid")).booking_status, "confirmed");
assert.equal((await apply("pay_1", "paid")).payment_id, "pay_1");
assert.equal(
  (await query("select count(*)::int as n from excursion_bookings")).rows[0].n,
  0,
  "unknown cost must not create accounting"
);
await query("select booking_set_supplier_cost($1,12000)", [order.id]);
assert.equal(
  (await query("select revenue_eur::text as revenue from excursion_bookings"))
    .rows[0].revenue,
  "230.0000000000000000"
);
const later = new Date(day);
later.setUTCDate(later.getUTCDate() + 7);
await query("select booking_reschedule($1,$2,$3,$4)", [
  order.id,
  "tokenhash",
  later.toISOString().slice(0, 10),
  "08:00",
]);
await assert.rejects(
  query("select booking_reschedule($1,$2,$3,$4)", [
    order.id,
    "wrong",
    date,
    "08:00",
  ]),
  /NOT_FOUND/
);
await query("select booking_enqueue_confirmation($1,$2,$3)", [
  order.id,
  "receipthash",
  "https://example.com",
]);
assert.ok(
  (await query("select booking_claim_email($1) as job", [order.id])).rows[0].job
);
assert.equal(
  (await query("select booking_claim_email($1) as job", [order.id])).rows[0]
    .job,
  null,
  "lease blocks duplicate email"
);
assert.equal(
  (await apply("pay_1", "partially_refunded", 1000, "2026-11-04T03:00:00Z"))
    .payment_status,
  "partially_refunded"
);
assert.equal(
  (await apply("pay_1", "paid", 0, "2026-11-04T02:00:00Z")).payment_status,
  "partially_refunded",
  "older event cannot undo refund"
);
assert.equal(
  (await apply("pay_1", "refunded", 23000, "2026-11-04T04:00:00Z"))
    .payment_status,
  "refunded"
);
assert.equal(
  (await apply("pay_2", "paid", 0, "2026-11-04T05:00:00Z")).booking_status,
  "needs_review"
);
assert.ok(
  (
    await query(
      "select * from booking_exceptions where reason='DUPLICATE_PAYMENT_REFUND_REVIEW'"
    )
  ).rows.length
);
// An enabled program with NULL readiness fields must fail CHECK, not pass UNKNOWN.
await assert.rejects(
  query(
    "insert into booking_programs(slug,name,enabled,adult_price_cents) values('missing','Missing',true,100)"
  ),
  /check constraint/
);
const fresh = await reserve({
  ...input,
  idempotencyKey: "33333333-3333-4333-8333-333333333333",
});
await query(
  "update booking_orders set checkout_expires_at=now()-interval '1 minute' where id=$1",
  [fresh.id]
);
assert.equal(
  (await query("select booking_expire_unstarted($1) as o", [fresh.id])).rows[0]
    .o.booking_status,
  "cancelled"
);
await assert.rejects(
  query("select booking_start_checkout($1,$2::jsonb)", [fresh.id, "{}"]),
  /CHECKOUT_EXPIRED/
);
await db.exec("set role anon");
await assert.rejects(
  query("select * from booking_orders"),
  /permission denied/
);
await assert.rejects(
  query("select booking_reserve($1::jsonb,$2,$3,$4)", [
    JSON.stringify(input),
    "h",
    "tokenhash",
    "clienthash",
  ]),
  /permission denied/
);
await db.exec("reset role");
// Charter package is bookable only with its payment mapping and the 72h cutoff.
const charter = (await query(`insert into booking_programs
  (slug,name,enabled,adult_price_cents,child_price_cents,terms_version,cancellation_terms,operating_weekdays,departure_times)
  values ('luxor-repulovel','Luxor private-aircraft package',false,25000,23500,'v1','Test terms',array[1,2,6],array['07:00'])
  returning id`)).rows[0].id;
const charterRequest = {...input, programId:charter, departureTime:"07:00", adults:1, children:1, infants:0,
  expectedTotalCents:48500, idempotencyKey:"e1111111-1111-4111-8111-111111111111"};
await assert.rejects(reserve(charterRequest),/PROGRAM_UNAVAILABLE/);
await query("update booking_programs set enabled=true,whop_product_id='prod_test' where id=$1",[charter]);
const charterOrder = await reserve(charterRequest);
assert.equal(charterOrder.total_cents,48500);
assert.match(charterOrder.program_name,/private-aircraft package/);
const tomorrow=(await query("select to_char((now() at time zone 'Africa/Cairo')::date+1, 'YYYY-MM-DD') as d")).rows[0].d;
await assert.rejects(query("select booking_validate_schedule($1,$2,'07:00')",[charter,tomorrow]),/DATE_UNAVAILABLE/);
await query("update booking_programs set slug='other-repulovel' where id=$1",[charter]);
await assert.rejects(reserve({...charterRequest,idempotencyKey:"e2222222-2222-4222-8222-222222222222"}),/PROGRAM_UNAVAILABLE/);
console.log(
  "PASS: migration, schedule rejection, quote race, idempotency, payment ordering, duplicate payment, accounting, reschedule, email lease, RLS grants"
);
const couponInput={...input,couponCode:"DEMO10",expectedTotalCents:22000,idempotencyKey:"44444444-4444-4444-8444-444444444444"};
const withCoupon=await reserve(couponInput,"coupon");
assert.equal(withCoupon.total_cents,22000);
assert.equal((await query("select status from guest_vouchers where code='DEMO10'")).rows[0].status,"issued");
await assert.rejects(reserve({...couponInput,idempotencyKey:"55555555-5555-4555-8555-555555555555"},"other"),/COUPON_UNAVAILABLE/);
await assert.rejects(query("update guest_vouchers set status='redeemed' where code='DEMO10'"),/coupon held/);
await query("set role service_role");
await query("select booking_apply_payment($1,'pay_coupon_fail','failed',0,now(),false,null)",[withCoupon.id]);
assert.equal((await query("select status from guest_vouchers where code='DEMO10'")).rows[0].status,"issued");
await query("select booking_apply_payment($1,'pay_coupon_ok','paid',0,now(),false,null)",[withCoupon.id]);
assert.equal((await query("select status from guest_vouchers where code='DEMO10'")).rows[0].status,"redeemed");
await query("reset role");
console.log("PASS: coupon value, hold, cash race, failed payment and successful redemption");
const multiProgram=(await query(`insert into booking_programs(slug,name,enabled,adult_price_cents,whop_product_id,terms_version,cancellation_terms,operating_weekdays,departure_times) values('other-test','Other trip',true,3000,'prod_second','v2','Second terms',array[1,3,5],array['14:00']) returning id`)).rows[0].id;
const extras=[{programId:multiProgram,excursionDate:date,departureTime:"14:00", adults:2,children:0,infants:0,termsVersion:"v2"}];
const multi=await reserve({...input,additionalSelections:extras,expectedTotalCents:29000,idempotencyKey:"66666666-6666-4666-8666-666666666666"},"multi");
assert.equal(multi.basket_items.length,2);
assert.equal(multi.total_cents,29000);
assert.equal(multi.whop_product_id,"prod_test");
assert.equal((await query("select count(*)::int n from booking_orders where id=$1",[multi.id])).rows[0].n,1);
await assert.rejects(reserve({...input,additionalSelections:[{...extras[0],departureTime:"07:00"}],expectedTotalCents:29000,idempotencyKey:"77777777-7777-4777-8777-777777777777"},"multi-closed"),/DATE_UNAVAILABLE/);
console.log("PASS: one checkout for multiple trips with separate schedules and terms");
const promoTrips=[{adults:7,adultPriceCents:4200},{adults:7,adultPriceCents:3000},{adults:3,adultPriceCents:6500},{adults:3,adultPriceCents:2500}].map(x=>({children:0,infants:0,childPriceCents:0,infantPriceCents:0,...x}));
const getOffer=async items=>(await query("select booking_basket_offer($1::jsonb) as offer",[JSON.stringify(items)])).rows[0].offer;
assert.deepEqual(await getOffer(promoTrips),{discountCents:7500,eligiblePeople:3,freeLine:4,airportTransfer:true});
assert.equal((await getOffer(promoTrips.slice(0,3))).discountCents,0);
const pChildren=promoTrips.map(x=>({...x,children:1,childPriceCents:500}));
assert.equal((await getOffer(pChildren)).discountCents,8000);
console.log("PASS: 3+1 on three shared travellers, airport benefit and mixed age fare");
const offerV2=async items=>(await query("select booking_basket_offer_v2($1::jsonb) as offer",[JSON.stringify(items)])).rows[0].offer;
const fourTrips=promoTrips.map((x,i)=>({...x,slug:['orange-bay','luxor','aquarium','super-safari'][i]}));
assert.deepEqual(await offerV2(fourTrips),{offerCode:"super-safari-v1",discountCents:7500,eligiblePeople:3,freeLine:4,airportTransfer:true});
const small=({...fourTrips[2],adultPriceCents:1000});
assert.equal((await offerV2([fourTrips[0],fourTrips[1],small,fourTrips[3]])).discountCents,7500);
assert.equal((await offerV2([fourTrips[0],{...fourTrips[1],slug:"orange-bay"},fourTrips[2],fourTrips[3]])).discountCents,0);
assert.equal((await offerV2(fourTrips.slice(0,3))).discountCents,0);
const split=[...fourTrips.slice(0,3),{...fourTrips[3],adults:2},{...fourTrips[3],adults:2}];
assert.equal((await offerV2(split)).eligiblePeople,3);
const paidChildren=fourTrips.map((x,i)=>({...x,children:2,infants:3,childPriceCents:i===3?1234:500,infantPriceCents:0}));
assert.equal((await offerV2(paidChildren)).eligiblePeople,5);
assert.equal((await offerV2(paidChildren)).discountCents,9968);
paidChildren[0].childPriceCents=0;
assert.equal((await offerV2(paidChildren)).discountCents,7500);
assert.equal((await offerV2([...fourTrips.slice(0,3),{...fourTrips[3],slug:"a-different-trip"}])).airportTransfer,true);

const newProgram = async (slug, price, childPrice, time) => (await query(`
  insert into booking_programs(slug,name,enabled,adult_price_cents,child_price_cents,whop_product_id,terms_version,cancellation_terms,operating_weekdays,departure_times)
  values($1,$1,true,$2,$3,'prod_test','v1','Test terms',array[1,3,5],array[$4]) returning id
`,[slug,price,childPrice,time])).rows[0].id;
const thirdId=await newProgram("third-paid",2000,null,"10:00");
const safariId=await newProgram("super-safari",3000,2000,"16:00");
const picks=[
 {...extras[0]},
 {programId:thirdId,excursionDate:date,departureTime:"10:00",adults:2,children:0,infants:0,termsVersion:"v1"},
 {programId:safariId,excursionDate:date,departureTime:"16:00",adults:3,children:1,infants:0,termsVersion:"v1"},
];
await query("insert into newsletter_subscribers(discount_code,discount_expires_at,discount_percent) values('SAFARI5',now()+interval '1 year',5)");
const request={...input,additionalSelections:picks,couponCode:"SAFARI5",expectedTotalCents:36100,idempotencyKey:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"};
const reserveV2=async (req,h) => (await query("select booking_reserve_v2($1::jsonb,$2,$3,$4) as o",[JSON.stringify(req),h,"tokenhash","clienthash"])).rows[0].o;
const safariOrder=await reserveV2(request,"safari-order");
assert.equal(safariOrder.total_cents,36100);
assert.deepEqual(safariOrder.customer.bookingOffers,{offerCode:"super-safari-v1",discountCents:6000,eligiblePeople:2,freeLine:4,airportTransfer:false});
assert.equal(safariOrder.line_items.find(x=>x.label==="Ajándék Super Safari").amountCents,-6000);
assert.equal(safariOrder.line_items.find(x=>x.label==="Kuponkedvezmény").amountCents,-1900);
assert.equal((await reserveV2(input,"h")).id, order.id, "new reservation endpoint preserves old idempotent orders");
await query("set role anon");
await assert.rejects(query("select booking_basket_offer_v2('[]')"),/permission denied/);
await assert.rejects(query("select booking_reserve_v2('{}','a','b','c')"),/permission denied/);
await query("reset role");
console.log("PASS: Super Safari preview parity scenarios, overlapping fare categories, distinct paid programs, repeated Safari dates, coupon and versioned rollout");
const mark = async (id, index, completed) => (await query(
  "select * from booking_set_item_completion($1,$2,$3)", [id,index,completed]
)).rows[0];
await assert.rejects(mark(safariOrder.id,0,true),/CHANGE_NOT_ALLOWED/);
await query("update booking_orders set booking_status='confirmed',payment_status='paid' where id=$1",[safariOrder.id]);
await query("set role authenticated");
await assert.rejects(mark(safariOrder.id,0,true),/permission denied/);
await query("reset role");
await query("set role service_role");
await assert.rejects(mark(safariOrder.id,4,true),/CHANGE_NOT_ALLOWED/);
for (const [i,checked] of [[2,[2]],[0,[0,2]],[0,[0,2]],[1,[0,1,2]]]) {
  const state=await mark(safariOrder.id,i,true);
  assert.deepEqual(state.fulfillment_checked_items,checked);
  assert.equal(state.fulfillment_completed_at,null);
}
const archived=await mark(safariOrder.id,3,true);
assert.deepEqual(archived.fulfillment_checked_items,[0,1,2,3]);
assert.ok(archived.fulfillment_completed_at);
assert.deepEqual(await mark(safariOrder.id,3,true),archived);
assert.deepEqual(await mark(safariOrder.id,0,false),{fulfillment_checked_items:[1,2,3],fulfillment_completed_at:null});
await query("reset role");
assert.deepEqual((await query("select total_cents,payment_status,booking_status from booking_orders where id=$1",[safariOrder.id])).rows[0],
  {total_cents:36100,payment_status:"paid",booking_status:"confirmed"});
console.log("PASS: per-item fulfillment, gift included, archive on last check, reopen, role isolation and payment unchanged");
const reminderTarget = (await query("select ((now() at time zone 'Africa/Cairo')::date + 1)::text as d")).rows[0].d;
const getReminder = async day => (await query("select booking_get_or_create_reminder($1) as r",[day])).rows[0].r;
assert.equal(await getReminder(reminderTarget), null);
await assert.rejects(getReminder("2000-01-01"), /CHANGE_NOT_ALLOWED/);
await query(`update booking_orders set starts_at=($1::date::timestamp at time zone 'Africa/Cairo')+interval '7 hours',
  fulfillment_checked_items='{0}', basket_items=jsonb_build_array(
    jsonb_build_object('startsAt',($1::date::timestamp at time zone 'Africa/Cairo')+interval '7 hours','programName','Checked','adults',1,'children',0,'infants',0),
    jsonb_build_object('startsAt',($1::date::timestamp at time zone 'Africa/Cairo')+interval '8 hours','programName','Tomorrow','adults',2,'children',1,'infants',0),
    jsonb_build_object('startsAt',(($1::date+1)::timestamp at time zone 'Africa/Cairo')+interval '10 hours','programName','Later','adults',1,'children',0,'infants',0)
  ) where id=$2`,[reminderTarget,safariOrder.id]);
await query("set role authenticated");
await assert.rejects(getReminder(reminderTarget),/permission denied/);
await query("reset role");
await query("set role service_role");
const reminder=await getReminder(reminderTarget);
assert.deepEqual(reminder,{programs:[{time:"08:00",program:"Tomorrow",people:3,booking:safariOrder.booking_code}],sent_at:null});
await query("update booking_reminder_digests set sent_at=now(),provider_id='fixture' where target_day=$1",[reminderTarget]);
assert.ok((await getReminder(reminderTarget)).sent_at);
await query("reset role");
console.log("PASS: Cairo next-day reminder, skipped completed program, no empty mail, daily deduplication, and private data access");
const late = async at => (await query("select booking_get_late_reminders($1) as r",[at])).rows[0].r;
const lateDay = "2026-12-21";
const before = "2026-12-20T06:59:00Z";
const after = "2026-12-20T11:30:00Z";
const pastMidnight = "2026-12-20T22:10:00Z";
await query("update booking_orders set starts_at=$1,provider_paid_at=$2,basket_items='[]',fulfillment_checked_items='{}' where id=$3",
  ["2026-12-21T06:00:00Z","2026-12-20T11:00:00Z",safariOrder.id]);
assert.deepEqual(await late(before),[]);
await query("set role anon");
await assert.rejects(late(after),/permission denied/);
await query("reset role");
await query("set role service_role");
const [lateJob] = await late(after);
assert.equal(lateJob.order_id,safariOrder.id);
assert.equal(lateJob.target_day,lateDay);
assert.equal(lateJob.programs[0].time,"08:00");
assert.equal(lateJob.same_day,false);
assert.deepEqual((await late(pastMidnight))[0],lateJob,"frozen payload across midnight retries");
await query("update booking_late_reminders set sent_at=now() where order_id=$1",[safariOrder.id]);
assert.deepEqual(await late(after),[]);
await query("reset role");
await query("delete from booking_late_reminders where order_id=$1",[safariOrder.id]);
await query("insert into booking_reminder_digests(target_day,programs,sent_at) values($1,$2::jsonb,now())",
 [lateDay,JSON.stringify(lateJob.programs)]);
assert.deepEqual(await late(after),[],"already in morning mail");
console.log("PASS: late confirmation, frozen retry, paid booking deduplication, and morning suppression");
await db.close();
