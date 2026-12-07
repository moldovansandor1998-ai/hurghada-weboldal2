import { db, rpc } from "./booking-runtime.js";

const cairoClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", hourCycle: "h23",
});

export function reminderDay(now) {
  const p = Object.fromEntries(cairoClock.formatToParts(now).map(({type,value})=>[type,value]));
  if (p.hour !== "08") return null;
  return new Date(Date.UTC(Number(p.year), Number(p.month)-1, Number(p.day)+1)).toISOString().slice(0,10);
}

export function reminderPayload(day, programs, recipient) {
  const safe = value => String(value ?? "").replace(/[\r\n\t]+/g," ").trim();
  const items = programs.map(p =>
    (p.time === "00:00" ? "Időpont egyeztetendő" : safe(p.time))
    + " · " + safe(p.program) + " · " + p.people + " fő · " + safe(p.booking));
  return {
    from: "support@fanvasia.com",
    to: [recipient],
    subject: "HurghadaProgramok – holnapi programok (" + day + ")",
    text: "Szia Sanyi!\n\nEzeket a holnapi programokat ma kell elküldeni a partnernek:\n\n"
      + items.join("\n")
      + "\n\nA feltüntetett idő a program tájékoztató indulási ideje, nem a pontos transzferidő."
      + "\nFoglalások: https://www.hurghadaprogramok.hu/admin/foglalasok",
  };
}

export async function deliverBookingReminder(now = new Date()) {
  const day = reminderDay(now);
  if (!day) return { outcome: "outside_window" };
  const job = await rpc("booking_get_or_create_reminder",{ p_target_day: day });
  if (!job?.programs?.length) return { outcome: "empty" };
  if (job.sent_at) return { outcome: "already_sent" };
  const receiptId = await sendReminderEmail(
    recipient => reminderPayload(day,job.programs,recipient), "hurghada-day-before-" + day);
  await db("booking_reminder_digests?target_day=eq."+day+"&sent_at=is.null", {
    method: "PATCH", body: { sent_at: new Date().toISOString(), provider_id: receiptId },
  });
  return { outcome: "sent" };
}

async function sendReminderEmail(makePayload,idempotencyKey) {
  const apiKey = process.env.BOOKING_REMINDER_RESEND_API_KEY || process.env.RESEND_API_KEY;
  const recipient = process.env.BOOKING_REMINDER_TO?.trim();
  if (!apiKey || !recipient || !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(recipient))
    throw new Error("Reminder email configuration missing");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(makePayload(recipient)),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Reminder email was not accepted");
  const receipt = await response.json();
  if (typeof receipt.id !== "string" || !receipt.id) throw new Error("Missing reminder email ID");
  return receipt.id;
}

export function lateReminderPayload(job,recipient) {
  const mail = reminderPayload(job.target_day,job.programs,recipient);
  mail.subject = "HurghadaProgramok – új foglalás másnapra (" + job.target_day + ")";
  mail.text=mail.text.replace("Ezeket a holnapi programokat ma kell elküldeni a partnernek:",
    job.same_day
      ? "Tegnap későn új, kifizetett foglalás érkezett. Ezek a programok ma indulnak:"
      : "Új, kifizetett foglalás érkezett. Ezeket a programokat még ma küldjétek el a partnernek:");
  return mail;
}

export async function deliverLateBookingReminders() {
  const jobs = await rpc("booking_get_late_reminders",{});
  const results = await Promise.allSettled(jobs.map(async job=>{
    const id = await sendReminderEmail(recipient=>lateReminderPayload(job,recipient),
      "hurghada-late-" + job.target_day + "-" + job.order_id);
    await db("booking_late_reminders?target_day=eq."+job.target_day+"&order_id=eq."+job.order_id+"&sent_at=is.null",{
      method:"PATCH",body:{sent_at:new Date().toISOString(),provider_id:id},
    });
  }));
  const failed=results.filter(r=>r.status==="rejected").length;
  if (failed) throw new Error("Late reminder delivery needs retry");
  return {sent:results.length};
}
