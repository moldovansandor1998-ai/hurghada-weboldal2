import { afterEach, it, expect, vi } from "vitest";
import admin from "../../api/booking-admin.js";
import { deliverBookingReminder, deliverLateBookingReminders, lateReminderPayload, reminderDay, reminderPayload } from "../../server/booking-reminder.js";
const requestDate=new Date("2026-12-07T06:00:00Z");
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
it("runs only in the 08:00 Cairo hour in winter and summer",()=>{
  expect(reminderDay(requestDate)).toBe("2026-12-08");
  expect(reminderDay(new Date("2026-12-07T05:00:00Z"))).toBeNull();
  expect(reminderDay(new Date("2026-07-01T05:00:00Z"))).toBe("2026-07-02");
  expect(reminderDay(new Date("2026-07-01T06:00:00Z"))).toBeNull();
  expect(reminderDay(new Date("2026-12-31T06:00:00Z"))).toBe("2027-01-01");
});
it("uses only the requested sender and recipient and marks uncertain pickup",()=>{
  const mail=reminderPayload("2026-12-08",[{program:"Safari",time:"00:00",people:2,booking:"HP-TEST",email:"not-for-export"}],"owner@example.test");
  expect(mail.from).toBe("support@fanvasia.com");
  expect(mail.to).toEqual(["owner@example.test"]);
  expect(mail.text).toContain("Időpont egyeztetendő · Safari · 2 fő · HP-TEST");
  expect(mail.text).not.toContain("not-for-export");
});
it("sends a same-date idempotent digest then persists the provider acceptance",async()=>{
  vi.stubEnv("SUPABASE_URL","https://db.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY","placeholder");
  vi.stubEnv("RESEND_API_KEY","placeholder");
  vi.stubEnv("BOOKING_REMINDER_TO","owner@example.test");
  const programs=[{program:"Safari",time:"08:00",people:1,booking:"HP-TEST"}];
  const mock=vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({programs,sent_at:null})))
    .mockResolvedValueOnce(new Response(JSON.stringify({id:"fixture-id"})))
    .mockResolvedValueOnce(new Response("[]"))
    .mockResolvedValueOnce(new Response(JSON.stringify({programs,sent_at:"2026-12-07T06:00:01Z"})))
    .mockResolvedValueOnce(new Response("null"));
  vi.stubGlobal("fetch",mock);
  expect(await deliverBookingReminder(requestDate)).toEqual({outcome:"sent"});
  expect(mock.mock.calls[1][1].headers["Idempotency-Key"]).toBe("hurghada-day-before-2026-12-08");
  expect(JSON.parse(mock.mock.calls[2][1].body).provider_id).toBe("fixture-id");
  expect(await deliverBookingReminder(requestDate)).toEqual({outcome:"already_sent"});
  expect(await deliverBookingReminder(requestDate)).toEqual({outcome:"empty"});
  expect(mock).toHaveBeenCalledTimes(5);
});
it("does not expose the cron action to the public or a preview",async()=>{
  vi.stubEnv("CRON_SECRET","fixture");
  const res={code:0,setHeader:vi.fn(),status(n){this.code=n;return this;},json:vi.fn()};
  vi.stubEnv("VERCEL_ENV","production");
  await admin({method:"GET",query:{action:"booking-reminder"},headers:{}},res);
  expect(res.code).toBe(404);
  vi.stubEnv("VERCEL_ENV","preview");
  await admin({method:"GET",query:{action:"booking-reminder"},headers:{authorization:"Bearer fixture"}},res);
  expect(res.code).toBe(404);
});

it("sends a later confirmed booking exactly to the configured owner and persists it",async()=>{
  vi.stubEnv("SUPABASE_URL","https://db.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY","placeholder");
  vi.stubEnv("RESEND_API_KEY","placeholder");
  vi.stubEnv("BOOKING_REMINDER_TO","owner@example.test");
  const job={order_id:"order-a",target_day:"2026-12-08",same_day:false,
    programs:[{program:"Safari",time:"08:00",people:1,booking:"HP-TEST"}]};
  const mock=vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify([job])))
    .mockResolvedValueOnce(new Response(JSON.stringify({id:"fixture-id"})))
    .mockResolvedValueOnce(new Response("[]"));
  vi.stubGlobal("fetch",mock);
  expect(await deliverLateBookingReminders()).toEqual({sent:1});
  expect(mock.mock.calls[1][1].headers["Idempotency-Key"]).toBe("hurghada-late-2026-12-08-order-a");
  expect(JSON.parse(mock.mock.calls[1][1].body)).toEqual(lateReminderPayload(job,"owner@example.test"));
  expect(JSON.parse(mock.mock.calls[2][1].body).provider_id).toBe("fixture-id");
});
