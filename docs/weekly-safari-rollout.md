# Heti ajándék Super Safari — staging checkpoint

**Not live.** Staging route refuses production and refuses the production database. No real transactions or production migrations were run.

- Thursday 14:00 inclusive to 14:20 exclusive, Africa/Cairo. Friday 14:00 excursion, confirmed published and also enabled in the live schedule for every weekday.
- One adult place, atomic on the database, no separate purchase and no compulsory photo. Existing three-program Super Safari bundle is untouched.
- API confirmation and checkout are separate from WhatsApp; optional pickup message and optional existing photo uploader.
- Existing named-hotel classifier only trusts its historical hotel whitelist or explicit external districts. An unknown hotel cannot be silently treated as in-city/free. Stage a validated lookup of districts (with clear switch to exact hotel rather than trusting user location text) before enabling.
- Confirmed outside-zone price for one place uses existing EUR 10 transfer quote. City-only success is supported in the isolated preview design; this is not approval to enable a city-only offer. Positive totals deliberately return a refusal and never open hosted Whop checkout.
- Booking orders currently exclude zero totals; the prepared transaction relaxes that only for weekly claim rows and adds a database-level singleton. Exercise remaining receipt/admin accounting behavior before deploying (do not include these bookings as €0 “card payments”; no Whop payment ID).
- UI status polls the no-cache server response; the server and DB independently enforce Cairo deadlines. Public timer uses server offset; backend is authoritative. Confirm end-to-end mobile flow in an isolated preview after the DB is available; current TS/JS syntax and isolated DB smoke checks passed.

## Paid transfer launch dependency
The existing hosted Whop checkout is unsuitable for a hard 20-minute deadline: its link deletion is periodic (5-minute maintenance), and a payment already in flight may settle even after deletion. Do not reuse it for the promotion.

Whop documents token-based direct payments with manual capture (https://docs.whop.com/api-reference/payments/create-payment). Verify an existing approved Whop account can create a buyer confirmation token via a PCI-hosted, no-PAN integration, then confirm expiry/3DS/poll behavior in a Whop sandbox. Current project has checkout credentials on production only; no sandbox secrets were read or created.

Suggested workflow:
1. Use only short-lived provider token and trusted quote (EUR/10.00); use capture false and omit auto-capture. Store provider idempotency before creation. No PAN, even in logs.
2. Validate account, payment, currency and exact amount from authenticated provider data. A paying customer is not a winner until the provider has reported a valid authorization and a transaction locks the one weekly place before the database deadline. Void late/losing holds; an unsettled temporary authorization can be visible on the bank statement, so disclose this before entry.
3. Persist the elected claimant/payment under lock before attempting capture so no second card can be captured. Publish the sold-out state before releasing the lock; store final capture on authenticated event/poll, and never show a guest a confirmed booking or email before proof. Retry with the same provider idempotency key. In uncertain capture state do not award a second customer; if definitely failed, release only within the window. Stop new authorizations at deadline.
4. Probe no-capture/void, late and reversed webhook, lost/retried network update, amount mismatch, stalled 3DS, parallel city + paid claim, no-double-charge, preview and production smoke. Production changes require verified isolated tests first; do not reveal draft booking link until deployed.
