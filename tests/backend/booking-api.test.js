import { afterEach, describe, it, expect, vi } from "vitest";
import handler from "../../api/booking.js";
import admin from "../../api/booking-admin.js";
import {
  requireAdmin,
  config,
  publicOrder,
} from "../../server/booking-runtime.js";
const response = () => ({
  code: 0,
  body: null,
  setHeader: vi.fn(),
  status(n) {
    this.code = n;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("API fail-closed and authentication", () => {
  it("catalog returns safe disabled state without server credentials", async () => {
    vi.stubEnv("SUPABASE_URL", "");
    const res = response();
    await handler(
      { method: "GET", query: { action: "catalog" }, headers: {} },
      res
    );
    expect(res.code).toBe(200);
    expect(res.body).toEqual({
      configured: false,
      enabled: false,
      programs: [],
    });
  });
  it("does not query database for guessed short status tokens", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const res = response();
    await handler(
      {
        method: "GET",
        query: {
          action: "status",
          bookingId: "11111111-1111-4111-8111-111111111111",
        },
        headers: { authorization: "Bearer guess" },
      },
      res
    );
    expect(res.code).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects user-editable user_metadata admin claims", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue({
          ok: true,
          json: async () => ({
            user_metadata: { is_admin: true },
            app_metadata: {},
          }),
        })
    );
    await expect(
      requireAdmin({ headers: { authorization: "Bearer test" } })
    ).rejects.toMatchObject({ status: 403 });
  });
  it("requires authenticated admin for maintenance without matching cron secret", async () => {
    const res = response();
    await admin(
      { method: "GET", query: { action: "maintenance" }, headers: {} },
      res
    );
    expect(res.code).toBe(401);
  });
  it("kill switch blocks new payments but keeps provider processing available", () => {
    for (const [key, value] of Object.entries({
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "test",
      WHOP_API_KEY: "test",
      WHOP_ACCOUNT_ID: "biz_test",
      WHOP_WEBHOOK_SECRET: "ws_test",
      BOOKING_SITE_ORIGIN: "https://example.com",
      BOOKING_PAYMENTS_ENABLED: "false",
    }))
      vi.stubEnv(key, value);
    expect(() => config({ payment: true })).not.toThrow();
    expect(() => config({ payment: true, checkout: true })).toThrow();
  });
  it("failed attempt is not permission to start another chargeable checkout", () => {
    const result = publicOrder({
      id: "x",
      program_id: "x",
      starts_at: "2027-01-01T06:00:00Z",
      booking_status: "held",
      payment_status: "failed",
      checkout_url: "https://whop.com/checkout/ch_test/",
      checkout_expires_at: "2099-01-01T00:00:00Z",
    });
    expect(result.canStartNewBooking).toBe(false);
    expect(result.checkoutUrl).toContain("whop.com");
  });
});

describe("one excursion per calendar day", () => {
  const id="11111111-1111-4111-8111-111111111111";
  const first={programId:id,excursionDate:"2027-02-01",departureTime:"08:00",adults:1,children:0,infants:0,termsVersion:"v1"};
  const second={...first,programId:"22222222-2222-4222-8222-222222222222",departureTime:"14:00"};
  const base={...first,hotelName:"Test Hotel",expectedTotalCents:8000,idempotencyKey:id,statusToken:"a".repeat(64),termsAccepted:true,customer:{name:"Test",email:"test@example.com",phone:"+36301234567",hotel:"Test Hotel",room:"100"}};
  it.each(["quote","checkout"])("rejects same dates even for different programs and times before any database or payment call (%s)",async action=>{
    for(const [key,value] of Object.entries({
      SUPABASE_URL:"https://example.supabase.co",SUPABASE_SERVICE_ROLE_KEY:"test",
      WHOP_API_KEY:"test",WHOP_ACCOUNT_ID:"biz_test",WHOP_WEBHOOK_SECRET:"ws_test",
      BOOKING_SITE_ORIGIN:"https://example.com",BOOKING_PAYMENTS_ENABLED:"true",
      BOOKING_RATE_LIMIT_SECRET:"test",BOOKING_RECEIPT_TOKEN_SECRET:"a".repeat(64),RESEND_API_KEY:"test",VERCEL_ENV:"production",
    })) vi.stubEnv(key,value);
    const fetch=vi.fn();vi.stubGlobal("fetch",fetch);
    for(const additionalSelections of [[second],[{...second,excursionDate:"2027-02-02"},{...second,excursionDate:"2027-02-02",departureTime:"15:00"}]]){
      const res=response();
      await handler({method:"POST",query:{action},headers:{origin:"https://example.com"},body:{...base,additionalSelections}},res);
      expect(res.code).toBe(400);
      expect(res.body.code).toBe("INVALID_SELECTION");
      expect(res.body.error).toContain("Egy napra csak egy program");
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});
