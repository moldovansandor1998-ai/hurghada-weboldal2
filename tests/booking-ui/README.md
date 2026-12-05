# Booking UI tests

## Project and mounted component tests

`npx vitest run tests/booking-ui`

Uses the pinned project jsdom dependency. `JSDOM_MODULE` optionally overrides its module path. No tests are skipped by default.

Checks include client safety, server-rendered calendar, mounted pending/failed/confirmed status, server-controlled rescheduling and permission to start a new booking, continued polling/recovery after failed payment, same-tick duplicate submit prevention, uncertain-checkout recovery, and isolated receipt access that preserves other pending payments.

These use mocked API responses, not the production backend or payment provider. The checkout test dispatches submit events directly to test the lock; it does not claim browser-native contact field validation coverage.

## Browser checks

Start local Vite, then run:

`PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/booking-ui/browser.mjs`

Optional: `BOOKING_TEST_URL` (default `http://127.0.0.1:3000`), `CHROMIUM_PATH` (default `/usr/bin/chromium`), `BOOKING_SCREENSHOTS` (default `/tmp/hurghada-ui-screenshots`).

The browser script blocks all non-local requests and mocks every booking endpoint. It checks weekday restrictions, date/time/count/transfer quote payloads, card-only checkout, duplicate submit, pending recovery after reload, rescheduling controls, and mobile overflow. Screenshots are generated only after Chromium runs successfully.

**Not executed in this environment:** Chromium exits before opening a page because the execution environment prohibits its process-singleton socket. Therefore desktop/mobile visual QA and screenshots remain unverified. Do not treat the browser script's presence as a passing browser test or live payment verification.
