import { createHmac } from "node:crypto";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import endpoint from "../../api/booking-webhook.js";
import { API_VERSION } from "../../server/booking-core.js";

const service = vi.hoisted(() => ({
  db: vi.fn(), processEvent: vi.fn(), waitUntil: vi.fn(),
}));
vi.mock("@vercel/functions", () => ({ waitUntil: service.waitUntil }));
vi.mock("../../server/booking-events.js", () => ({ processEvent: service.processEvent }));
vi.mock("../../server/booking-runtime.js", async load => ({ ...(await load()), db: service.db }));

const key = "test-signing-key-not-production";
const merchant = "biz_Example";
function request(overrides = {}, secret = key) {
  const event = { id: "msg_DecemberFixture", api_version: "v1", api_version_date: API_VERSION,
    account_id: merchant, type: "payment.succeeded", data: { id: "pay_Example" }, ...overrides };
  const raw = Buffer.from(JSON.stringify(event));
  const ts = String(Math.floor(Date.now()/1000));
  const signature = createHmac("sha256", secret).update(`${event.id}.${ts}.`).update(raw).digest("base64");
  const req = Readable.from([raw]);
  req.method = "POST";
  req.headers = { "webhook-id": event.id, "webhook-timestamp": ts, "webhook-signature": `v1,${signature}` };
  return req;
}
function res() {
  return { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), setHeader: vi.fn() };
}
function configure() {
  for (const [k,v] of Object.entries({ SUPABASE_URL:"https://test.invalid", SUPABASE_SERVICE_ROLE_KEY:"mock",
    BOOKING_SITE_ORIGIN:"https://booking.invalid", WHOP_ACCOUNT_ID:merchant, WHOP_API_KEY:"mock", WHOP_WEBHOOK_SECRET:key }))
    vi.stubEnv(k,v);
  service.db.mockResolvedValue([]);
  service.processEvent.mockResolvedValue({});
}
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe("production callback contract exercised with Whop's dated signed envelope", () => {
  it("accepts the matching signed account and durably records a payment event", async () => {
    configure();
    const reply = res();
    await endpoint(request(), reply);
    expect(reply.status).toHaveBeenCalledWith(200);
    expect(reply.json).toHaveBeenCalledWith({ received:true });
    expect(service.db).toHaveBeenCalledWith("booking_payment_events", expect.objectContaining({
      method:"POST", body:{ id:"msg_DecemberFixture", event_type:"payment.succeeded", account_id:merchant, payment_id:"pay_Example" },
    }));
    expect(service.processEvent).toHaveBeenCalledWith("msg_DecemberFixture");
  });
  it("rejects Whop's signed sample payload for another merchant without storing it", async () => {
    configure();
    const reply = res();
    await endpoint(request({ account_id:"biz_Other" }), reply);
    expect(reply.status).toHaveBeenCalledWith(400);
    expect(service.db).not.toHaveBeenCalled();
  });
  it("rejects an invalid signature before any database access", async () => {
    configure();
    const reply = res();
    await endpoint(request({}, "wrong"), reply);
    expect(reply.status).toHaveBeenCalledWith(401);
    expect(service.db).not.toHaveBeenCalled();
  });
});
