# Card-only excursion booking: local implementation and release checklist

## State of this work

This implementation is **not activated**. No database migration, credential setup,
real payment, email, deployment, or live product configuration was performed.
The public catalog deliberately reports unavailable until server configuration is
complete. The migration does not enable any product. `booking-programs.seed.json`
is reviewed starter data only; importing it is a separate deployment action.

There is **no excursion capacity or inventory limit**. Every published operating
day can accept bookings. A unique Whop variant has stock 1 solely to prevent the
same *individual checkout order* being purchased repeatedly. Other guests get
new orders. There is no cash-booking API: cash arrangements stay on WhatsApp.

## Files and API contract

Three Vercel functions: `booking`, `booking-webhook`, `booking-admin`.
All customer/admin responses are `Cache-Control: no-store`.

- GET `/api/booking?action=catalog`: readiness plus enabled programs. Fares are
  integer EUR cents; a NULL child/infant fare disables that category.
- GET `action=availability&programId=UUID`: allowed weekdays and Cairo departure times.
- POST `action=quote`: `{programId,excursionDate,departureTime,adults,children,infants,hotelName}`.
  Date is `YYYY-MM-DD`; time `HH:mm`, Africa/Cairo local. Returns server price,
  lineItems, startsAt and termsVersion/cancellationTerms.
- POST `action=checkout`: same selection, plus `expectedTotalCents`, `customer`
  `{name,email,phone,hotel,room}`, `termsAccepted:true`, `termsVersion`, UUID
  `idempotencyKey`, and client-generated 32-byte random hex `statusToken`.
  Reuse *all* fields unchanged on retry. An admin price change causes PRICE_CHANGED;
  changed terms cause TERMS_CHANGED. No caller-supplied final amount is trusted.
- GET `action=status&bookingId=UUID` or `&idempotencyKey=UUID`, Authorization bearer
  status token. Returns non-PII booking/payment state and safe pending checkout URL.
  `canStartNewBooking` is authoritative: a failed attempt is not a closed checkout.
- POST `action=reschedule`: `{bookingId,excursionDate,departureTime}`, same bearer
  token. Only a fully paid confirmed booking at least 24 hours before its existing
  departure can be moved to another valid future departure for the same program.
- GET `/api/booking-admin`: catalog, latest 200 orders, latest 200 exceptions.
- POST `/api/booking-admin`: `saveProgram`, `reconcile`, or `setSupplierCost`.
  Admin identity is verified with Supabase `/auth/v1/user` and only
  `app_metadata.is_admin === true`. Never `user_metadata`.
- GET `/api/booking-admin?action=maintenance`: standard Vercel `CRON_SECRET` bearer,
  or authenticated admin. Processes bounded batches of durable events, email
  retries, and payment reconciliation. A cron schedule is a deployment prerequisite;
  this code does not schedule or call a live service by itself.

## Required server-only environment

Never use `VITE_` for these secrets. Do not put them in commits or browser code.

- `SUPABASE_URL` (existing project URL)
- `SUPABASE_SERVICE_ROLE_KEY` (server key, never anon/publishable)
- `WHOP_API_KEY`, `WHOP_ACCOUNT_ID`, `WHOP_WEBHOOK_SECRET` (literal `ws_...` secret)
- `BOOKING_SITE_ORIGIN` (exact production HTTPS origin, no trailing slash)
- `BOOKING_RATE_LIMIT_SECRET` (strong random secret for hashed abuse-limit keys)
- `BOOKING_RECEIPT_TOKEN_SECRET` (at least 32 cryptographically random characters;
  stable for existing receipt links; rotating it requires a token migration)
- `RESEND_API_KEY`, with the existing `uzenet@hurghadaprogramok.hu` sender authorized
- `CRON_SECRET` (strong random scheduler secret)
- `BOOKING_PAYMENTS_ENABLED=false` until deployment checklist passes; then `true`.
  Turning this off blocks new checkouts, **not** existing payment/refund processing.

No API key was generated as part of this implementation. Configuration, any new
persistent grants, provider terms, publication, real charges and email tests need
separate approval. Verify account permissions through approved setup.

## Database and catalog setup (requires approval)

1. Apply `supabase/migrations/20261104020833_card_only_bookings.sql` to staging first.
   It expects existing `excursion_bookings` with the schema documented by the task.
   Postgres 15+ is required for NULLS NOT DISTINCT. All new tables enable RLS and
   revoke anon/authenticated/public access; only service_role gets table/RPC access.
2. Review/import starter program JSON. Names, adult prices and days come from
   `src/data/programs.ts`. The data is NOT automatically imported or enabled.
3. Configure each Whop product, actual age fares and labels, approved cancellation
   text/version and departure times. Child/infant amounts are intentionally NULL:
   existing age text overlaps at age 5 and must not be silently interpreted.
4. Five ambiguous start schedules remain empty: both Cairo programs (published
   01:00–02:00 window), Turkish bath, Grand Aquarium, Ozirea VIP. Owner must select
   precise bookable nominal starts. Other starts use published times. Actual hotel
   pickup may be coordinated separately, as the receipt states.
5. Transfer policy is the existing public policy per group/per excursion: Hurghada
   included; other listed zones 1–4 persons EUR10, 5–6 EUR15, above 6 EUR25.
   Infants count unless operator explicitly changes `transfer_infants_count`.
6. Existing prices stay unchanged. There is no separate card surcharge. Tax-inclusive final offer,
   account tax settings, actual fees, consumer terms and any future pricing change
   require review before enabling. Public EUR total must agree with checkout.

## December specifications

- Checkout accepts free-text hotel names; the server derives a zone rather than
  trusting the browser. Verified common aliases and explicit district names
  cover supported examples, not all historic hotels. Unknowns are payable for
  the program only and flagged for WhatsApp follow-up. Do not treat a missing
  old fee as evidence a hotel is in an included zone.
- Normal deadline is 14 hours, Mahmya and flight products are 72 hours in Cairo.
  Flight products remain card-disabled until policy eligibility is verified.
  Time controls are filtered on the client; the database independently rejects
  off-days and stale selections. The order link is hidden locally at the deadline.
  A payment made after expiry, or a paid record lacking a reliable paid_at, is
  quarantined for review, not automatically confirmed or refunded. Whop capture
  cannot be assumed to expire merely because our payment link is hidden.
- Required email and WhatsApp; Hungarian 06 and international formats accepted.
  A format check is not proof that a number is registered with WhatsApp.
  Dispatch is manual, the prior evening 20:00–22:00 local. Paid bookings after
  that window are flagged in admin and still follow the agreed deadline.
- Do not enable production until account eligibility, tax mode, Whop webhook and
  exact amount, sender, schedulable maintenance and the rollout prerequisites
  below have been verified. Preview mode explicitly prevents live checkout.

## Whop integration and guarantees

Pinned current API: `https://api.whop.com/api/v1`, `Api-Version-Date: 2026-11-03-1`.
The current `variant` schema is used, not legacy `plan` checkout requests. Each
order persists the exact checkout request before the network call and uses a stable
provider Idempotency-Key. Never retry an uncertain creation beyond 23 hours, inside
Whop's documented 24-hour retention. Recovery within that window replays the exact
request, obtains the missing mapping and disables expired links.

Inline variants are one-time EUR, stock 1, non-recurring, hidden, and card-only.
Before exposing the URL, the variant is patched to disable adaptive pricing and
multiple quantity, then the current checkout configuration is reread/validated.
Required provider permissions include checkout create/read/delete, variant update,
payment list/read, and metadata visibility. Test the exact account scopes in staging.

Webhooks must use envelope `v1`, date pin `2026-11-03-1`, and the exact configured
account. Configure payment.succeeded, payment.failed, payment.pending,
payment.canceled, refund.created/refund.updated, dispute.created/dispute.updated.
The raw body is verified before parsing: HMAC-SHA256 of id.timestamp.raw-body,
constant-time comparison, ±5-minute timestamp check. Whop's literal complete
`ws_...` secret is the HMAC key (verified against official SDK 2.7.0 helper).

After a durable minimal event inbox insert, `waitUntil` performs provider reread,
transactional state transition and confirmation. Maintenance recovers interrupted
background work. Configure the maintenance schedule and monitor its failures before
activation. There are now 15 Vercel functions in this repository, exceeding the 12-function Hobby limit. Verify a compatible plan or consolidate separately before deployment; also verify duration limits.

Only provider-retrieved payment facts are authoritative: exact account, checkout,
variant, booking metadata, card method, and charged EUR presentment amount. USD
settlement is allowed for the US LLC when EUR presentment exactly matches the order.
The success redirect does not mark anything paid. No card details reach this server.
Provider timestamps and durable unique payment/event IDs prevent duplicate or
out-of-order delivery from reversing a refund or creating another booking. A second
paid payment on the same booking is quarantined for refund review, never fulfilled
again. Failed attempts do not invalidate another successful payment.

Expired links are disabled during maintenance. This is not proof an in-flight
payment cannot settle; uncertain orders stay reviewable, and the customer must not
be told to repay blindly. A verified late payment for a future departure confirms
normally; after departure it requires operator review/compensation. Refunds and
disputes create durable exceptions. There is no automatic refund action.

## Confirmation email and receipt access

Only verified, confirmed, paid orders enqueue a receipt. The outbox freezes the
recipient and message facts, stores only a receipt token hash, and reconstructs a
high-entropy token via HMAC from a server-only secret. The link is:
`/foglalas/allapot#booking=UUID&token=64hex`.
Fragments are not sent in HTTP requests. The browser must consume and remove the
fragment before rendering third-party resources. Do not log the token.

The outbox uses a transactional two-minute lease and stable Resend idempotency key.
A crash or uncertain network response is retried within 23 hours; after that it is
marked needs_review rather than risking a second message outside Resend's 24-hour
idempotency window. `sent` means provider accepted, not confirmed inbox delivery.
No receipt is sent for merely pending/failed/redirected checkouts. A scheduled
maintenance caller is required to recover failed sends after webhook acknowledgement.

## Accounting

Online confirmed bookings remain visible in the new admin before supplier cost is
known. Unknown supplier cost is NULL, not zero. `setSupplierCost` writes the existing
excursion ledger exactly once using `source_key=online:UUID`, only after payment is
verified and the actual supplier cost is supplied. Refund observations update gross
revenue net of refunded EUR, and exceptions require operator review. Gross receipts
are not processor net proceeds or profit. Raw settlement-currency totals, refunds and amount-after-fees are recorded separately in payment observations, never silently relabeled as EUR. No fabricated Whop fee is booked.

## Verification performed offline

- `npx vitest run tests/backend` validates selection, prices,
  missing fares, exact money/FX, card-only body, payment mapping, refunds, webhook
  signatures/replays, status privacy, receipt fragment links, and mocked actual outbox sends/retries/suppression.
- `tests/backend/database-check.mjs` runs against isolated PGlite, never live
  Supabase. It applies the actual migration and tests schedule rejection,
  idempotency, price races, payment order/duplicates/refunds, accounting, token
  authorization, rescheduling, email leases, and denied anon access.
  Install `@electric-sql/pglite@0.3.14` in an isolated temporary directory and set
  `PGLITE_PATH` to its `dist/index.js` before running with Node.
- Real provider integration, staging checkout/3DS, webhook delivery, actual account
  tax/fees, live legacy schema compatibility, delivery monitoring, and production
  browser end-to-end tests remain release gates. Local tests do not prove these.

## Primary references checked

- https://docs.whop.com/api-reference/beta/checkout-configurations/create-a-checkout-configuration
- https://docs.whop.com/api-reference/beta/checkout-configurations/checkout-configuration
- https://docs.whop.com/api-reference/beta/payments/retrieve-payment
- https://docs.whop.com/api-reference/beta/payments/list-payments
- https://docs.whop.com/developer/guides/webhooks
- https://docs.whop.com/developer/api/idempotency
- https://docs.whop.com/developer/api/migrate-from-previous-versions
- Official npm `@whop/sdk@2.7.0`, `helpers/verifyWebhook`
- https://resend.com/docs/dashboard/emails/idempotency-keys
- https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package
- https://supabase.com/changelog.md

## Frontend privacy and terms release gate

The existing Meta Pixel is not loaded on `/foglalas` or `/admin`, including
legacy hash paths. Booking entry links use document navigation so an already
loaded homepage pixel cannot remain active in a payment form. Receipt access is
separate from a current unfinished checkout and never replaces its recovery key.
Sensitive HTML routes have no-referrer, noindex and frame-denial headers.

`docs/card-booking-terms.DRAFT.hu.md` is a **provisional draft**, not published or
approved legal text. Review the actual LLC, operator/intermediary role, applicable
consumer law and cancellation fairness before using it. Existing package terms
are untouched. Publish approved individual-program terms to the ÁSZF page and
configure their version before enabling payment.

Pinned development dependencies now make offline verification reproducible:
`npm ci`, `npm run check`, `npm run build`, `npm run test:booking`.
Real browser/mobile verification remains blocked in this workspace by Chromium's
prohibited socket. No screenshot or real-payment end-to-end result is claimed.
