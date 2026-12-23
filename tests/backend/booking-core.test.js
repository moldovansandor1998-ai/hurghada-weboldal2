import { describe, it, expect } from "vitest";
import { createHmac } from "node:crypto";
import {
  parseCheckout,
  parseSelection,
  calculateQuote,
  moneyCents,
  verifyPayment,
  verifyWebhook,
  checkoutBody,
  API_VERSION,
} from "../../server/booking-core.js";
import { publicOrder, config } from "../../server/booking-runtime.js";
import { receiptPayload } from "../../server/booking-email.js";
const id = "11111111-1111-4111-8111-111111111111";
const selection = {
  programId: id,
  excursionDate: "2027-02-01",
  departureTime: "08:00",
  adults: 2,
  children: 1,
  infants: 1,
  transferZone: "hurghada",
  hotelName: "Test Hotel",
};
const checkout = {
  ...selection,
  expectedTotalCents: 25000,
  idempotencyKey: id,
  statusToken: "a".repeat(64),
  termsAccepted: true,
  termsVersion: "2026-11",
  customer: {
    name: "Test Guest",
    email: "A@example.com",
    phone: "+36123456789",
    hotel: "Test Hotel",
    room: "",
    roomPending: true,
  },
};
const program = {
  adult_price_cents: 8500,
  child_price_cents: 6000,
  infant_price_cents: 0,
  child_label: "5–11 év",
  infant_label: "0–4 év",
  transfer_infants_count: true,
};
const order = {
  id,
  program_id: id,
  booking_code: "HP-123",
  whop_product_id: "prod_test",
  checkout_id: "ch_test",
  variant_id: "plan_test",
  total_cents: 23000,
  program_name: "Luxor",
  booking_status: "confirmed",
  payment_status: "paid",
  starts_at: "2027-02-01T06:00:00Z",
  terms_version: "v1",
};
const eur = amount => ({ amount, currency: "eur", decimals: 2 });
const payment = {
  id: "pay_test",
  account_id: "biz_test",
  checkout_configuration_id: "ch_test",
  variant_id: "plan_test",
  metadata: { booking_id: id, booking_code: "HP-123" },
  total: eur("230.00"),
  payment_method_type: "card",
  status: "paid",
  updated_at: "2026-11-04T02:00:00Z",
};
describe("server booking validation", () => {
  it("normalizes contact and keeps trusted selection only", () => {
    const p = parseCheckout({
      ...checkout,
      totalCents: 1,
      paymentMethod: "cash",
    });
    expect(p.customer.email).toBe("a@example.com");
    expect(p.totalCents).toBeUndefined();
    expect(p.paymentMethod).toBeUndefined();
  });
  it.each([
    { adults: 0 },
    { children: -1 },
    { infants: 1.1 },
    { hotelName: "" },
    { departureTime: "25:00" },
  ])("rejects malformed selection %j", change =>
    expect(() => parseSelection({ ...selection, ...change })).toThrow()
  );
  it.each([
    { termsAccepted: false },
    { statusToken: "guess" },
    { expectedTotalCents: 0 },
    { idempotencyKey: "x" },
  ])("requires safe checkout %j", change =>
    expect(() => parseCheckout({ ...checkout, ...change })).toThrow()
  );
  it("keeps multiple excursions on different dates, including repeated program IDs", () => {
    const additionalSelections = [
      {...selection, excursionDate:"2027-02-02", termsVersion:"v1"},
      {...selection, excursionDate:"2027-02-03", termsVersion:"v1"}
    ];
    const parsed=parseCheckout({...checkout,additionalSelections});
    expect(parsed.additionalSelections.map(i=>i.excursionDate)).toEqual(["2027-02-02","2027-02-03"]);
  });
  it("prices only server fares and transfer tiers including infants", () => {
    expect(calculateQuote(program, selection).totalCents).toBe(23000);
    expect(
      calculateQuote(program, { ...selection, transferZone: "makadi" })
        .totalCents
    ).toBe(24000);
    expect(
      calculateQuote(program, {
        ...selection,
        infants: 2,
        transferZone: "makadi",
      }).totalCents
    ).toBe(24500);
    expect(
      calculateQuote(program, {
        ...selection,
        infants: 4,
        transferZone: "makadi",
      }).totalCents
    ).toBe(25500);
  });
  it("never invents unspecified child fares", () =>
    expect(() =>
      calculateQuote({ ...program, child_price_cents: null }, selection)
    ).toThrow());
  it("money parses exact decimal cents and rejects currency drift", () => {
    expect(moneyCents(eur("12.34"))).toBe(1234);
    expect(() => moneyCents({ ...eur("12.34"), currency: "usd" })).toThrow();
    expect(() => moneyCents(eur("1.001"))).toThrow();
  });
  it("only card one-time checkout with one group per unique variant", () => {
    const p = checkoutBody(order, {
      accountId: "biz_test",
      origin: "https://example.com",
    });
    expect(p.variant.billing_type).toBe("one_time");
    expect(p.variant.stock).toBe(1);
    expect(p.payment_method_configuration).toEqual({
      enabled: ["card"],
      disabled: [],
      include_platform_defaults: false,
    });
    expect(p.redirect_url).not.toContain("token");
  });
});
describe("payment verification", () => {
  it("requires paid provider state, not redirect claims", () => {
    expect(verifyPayment(payment, order, "biz_test").state).toBe("paid");
    expect(
      verifyPayment({ ...payment, status: "pending" }, order, "biz_test").state
    ).toBe("pending");
  });
  it.each([
    { account_id: "biz_other" },
    { total: eur("1.00") },
    { checkout_configuration_id: "ch_other" },
    { variant_id: "plan_other" },
    { payment_method_type: "cash" },
    { metadata: {} },
  ])("rejects mismatch %j", change =>
    expect(() =>
      verifyPayment({ ...payment, ...change }, order, "biz_test")
    ).toThrow()
  );
  it("supports USD settlement with verified exact EUR presentment", () => {
    const fx = {
      ...payment,
      total: { amount: "250.00", currency: "usd", decimals: 2 },
      presentment_total: eur("230.00"),
      refunded_amount: { amount: "0.00", currency: "usd", decimals: 2 },
    };
    expect(verifyPayment(fx, order, "biz_test").state).toBe("paid");
  });
  it("handles full and partial refunds", () => {
    expect(
      verifyPayment(
        { ...payment, refunded_amount: eur("230") },
        order,
        "biz_test"
      ).state
    ).toBe("refunded");
    expect(
      verifyPayment(
        { ...payment, refunded_amount: eur("10") },
        order,
        "biz_test"
      ).state
    ).toBe("partially_refunded");
  });
  it("surfaces disputes separately", () =>
    expect(
      verifyPayment(
        { ...payment, substatus: "dispute_needs_response" },
        order,
        "biz_test"
      ).review
    ).toBe(true));
});
describe("Standard Webhooks", () => {
  const now = Date.parse("2026-11-04T02:00:00Z");
  const timestamp = String(now / 1000);
  const secret = "ws_test_secret";
  const raw = Buffer.from(
    JSON.stringify({
      id: "msg_test",
      type: "payment.succeeded",
      api_version_date: API_VERSION,
    })
  );
  const signature = createHmac("sha256", secret)
    .update(`msg_test.${timestamp}.`)
    .update(raw)
    .digest("base64");
  const headers = {
    "webhook-id": "msg_test",
    "webhook-timestamp": timestamp,
    "webhook-signature": `v1,${signature}`,
  };
  it("verifies literal ws_ secret and original bytes", () =>
    expect(verifyWebhook(raw, headers, secret, now).id).toBe("msg_test"));
  it("rejects altered body and signature", () => {
    expect(() =>
      verifyWebhook(Buffer.from("{}"), headers, secret, now)
    ).toThrow();
    expect(() =>
      verifyWebhook(
        raw,
        { ...headers, "webhook-signature": "v1,eA==" },
        secret,
        now
      )
    ).toThrow();
  });
  it("rejects old and future replay timestamps", () => {
    expect(() => verifyWebhook(raw, headers, secret, now + 301000)).toThrow();
    expect(() => verifyWebhook(raw, headers, secret, now - 301000)).toThrow();
  });
});
describe("status and receipt privacy", () => {
  it("never exposes customer PII or hashes in public status", () => {
    const result = publicOrder({
      ...order,
      customer: checkout.customer,
      status_token_hash: "secret",
    });
    expect(result.customer).toBeUndefined();
    expect(result.status_token_hash).toBeUndefined();
    expect(result.excursionDate).toBe("2027-02-01");
    expect(result.departureTime).toBe("08:00");
  });
  it("receipt link uses fragment token, not query string", () => {
    const result = receiptPayload(
      {
        ...order,
        order_id: id,
        origin: "https://example.com",
        email: "a@example.com",
        name: "A",
        adults: 1,
        children: 0,
        infants: 0,
      },
      "a".repeat(64)
    );
    expect(result.text).toContain(`#booking=${id}&token=`);
    expect(result.text).not.toContain("?token=");
  });
  it("fails closed without server configuration", () =>
    expect(() => config({ payment: true })).toThrow());
});
it('uses the payment time, not delayed webhook or provider update time, for cutoff',()=>{
  const hold = {...order,checkout_expires_at:'2026-12-05T20:00:00Z'}
  const delayed = {...payment,paid_at:'2026-12-05T19:59:00Z',updated_at:'2026-12-05T20:01:00Z'}
  expect(verifyPayment(delayed,hold,'biz_test').review).toBe(false)
  expect(verifyPayment({...delayed,paid_at:'2026-12-05T20:00:01Z'},hold,'biz_test').review).toBe(true)
  expect(verifyPayment({...delayed,paid_at:null},hold,'biz_test').review).toBe(true)
})

it("requires a room number or explicit WhatsApp follow-up",()=>{
  expect(()=>parseCheckout({...checkout,customer:{...checkout.customer,roomPending:false}})).toThrow(/szobaszámot/);
  expect(parseCheckout({...checkout,customer:{...checkout.customer,room:"B-204",roomPending:false}}).customer.room).toBe("B-204");
});
