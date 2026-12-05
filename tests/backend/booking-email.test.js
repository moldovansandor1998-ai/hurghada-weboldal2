import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { hash } from "../../server/booking-core.js";
const mocks = vi.hoisted(() => ({
  db: vi.fn(),
  rpc: vi.fn(),
  exception: vi.fn(),
  oneOrder: vi.fn(),
}));
vi.mock("../../server/booking-runtime.js", () => mocks);
import { deliverConfirmation, receiptPayload } from "../../server/booking-email.js";
const id = "11111111-1111-4111-8111-111111111111";
const secret = "a".repeat(64);
const token = createHmac("sha256", secret)
  .update(`booking-receipt:v1:${id}`)
  .digest("hex");
const snapshot = {
  order_id: id,
  booking_code: "HP-TEST",
  origin: "https://example.com",
  email: "guest@example.com",
  name: "Guest",
  hotel: "Hotel",
  program_name: "Luxor",
  starts_at: "2027-02-01T06:00:00Z",
  adults: 2,
  children: 0,
  infants: 0,
  total_cents: 17000,
  terms_version: "v1",
  cancellation_terms: "Test terms",
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("BOOKING_RECEIPT_TOKEN_SECRET", secret);
  vi.stubEnv("RESEND_API_KEY", "re_test");
  mocks.db.mockResolvedValue([]);
  mocks.exception.mockResolvedValue(undefined);
  mocks.oneOrder.mockResolvedValue({
    booking_status: "confirmed",
    payment_status: "paid",
  });
  mocks.rpc.mockImplementation(async (name, body) =>
    name === "booking_claim_email"
      ? { snapshot, token_hash: hash(token) }
      : body.p_payload
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("durable receipt delivery", () => {
  it("freezes token-free payload and sends stable idempotent confirmation", async () => {
    const send = vi
      .fn()
      .mockResolvedValue({
        ok: true,
        json: async () => ({ id: "email_test" }),
      });
    vi.stubGlobal("fetch", send);
    await deliverConfirmation(id);
    expect(send).toHaveBeenCalledOnce();
    const freeze = mocks.rpc.mock.calls.find(
      ([name]) => name === "booking_freeze_email_payload"
    )[1].p_payload;
    // Clone before substitution is persisted by real JSON/RPC transport; mocked object
    // returns by reference, so inspect RPC string serialization through the helper below.
    expect(freeze.to).toEqual(["guest@example.com"]);
    const request = send.mock.calls[0][1];
    expect(request.headers["Idempotency-Key"]).toBe(
      `booking-confirmation:${id}:v1`
    );
    expect(JSON.parse(request.body).text).toContain(
      `#booking=${id}&token=${token}`
    );
    expect(mocks.db).toHaveBeenCalledWith(
      expect.stringContaining("booking_email_outbox"),
      expect.objectContaining({
        body: expect.objectContaining({
          state: "sent",
          provider_id: "email_test",
        }),
      })
    );
  });
  it("never persists the receipt bearer token in its frozen template", async () => {
    let frozen;
    mocks.rpc.mockImplementation(async (name, body) => {
      if (name === "booking_claim_email")
        return { snapshot, token_hash: hash(token) };
      frozen = JSON.stringify(body.p_payload);
      return structuredClone(body.p_payload);
    });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue({
          ok: true,
          json: async () => ({ id: "email_test" }),
        })
    );
    await deliverConfirmation(id);
    expect(frozen).toContain("__BOOKING_ACCESS_TOKEN__");
    expect(frozen).not.toContain(token);
  });
  it("retains uncertain sends for idempotent recovery", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    await deliverConfirmation(id);
    expect(mocks.db).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ body: { state: "pending", lease_until: null } })
    );
    expect(mocks.exception).toHaveBeenCalledWith(
      id,
      "CONFIRMATION_EMAIL_RETRY_REQUIRED"
    );
  });
  it("suppresses stale paid receipts after refund", async () => {
    mocks.oneOrder.mockResolvedValue({
      booking_status: "needs_review",
      payment_status: "refunded",
    });
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    await deliverConfirmation(id);
    expect(send).not.toHaveBeenCalled();
    expect(mocks.exception).toHaveBeenCalledWith(
      id,
      "RECEIPT_SUPPRESSED_STATE_CHANGED"
    );
  });
  it("does not send when another worker owns the lease", async () => {
    mocks.rpc.mockResolvedValue(null);
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    await deliverConfirmation(id);
    expect(send).not.toHaveBeenCalled();
  });
});

it("includes the booking number in the guest WhatsApp link, never the access token",()=>{
  const mail=receiptPayload(snapshot,token);
  expect(mail.subject).toContain("HP-TEST");
  expect(mail.text).toContain("Foglalási szám: HP-TEST");
  const wa=mail.text.split("\n").find(l=>l.startsWith("https://wa.me/"));
  expect(new URL(wa).pathname).toBe("/36206185741");
  expect(new URL(wa).searchParams.get("text")).toContain("HP-TEST");
  expect(wa).not.toContain(token);
});
