import { createHmac } from "node:crypto";
import { hash } from "./booking-core.js";
import { db, rpc, exception, oneOrder } from "./booking-runtime.js";
const tokenFor = id => {
  const secret = process.env.BOOKING_RECEIPT_TOKEN_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("Receipt token secret missing");
  return createHmac("sha256", secret)
    .update(`booking-receipt:v1:${id}`)
    .digest("hex");
};
export async function enqueueConfirmation(order) {
  if (order.booking_status !== "confirmed" || !["paid","cash_on_site"].includes(order.payment_status))
    return;
  const token = tokenFor(order.id);
  await rpc("booking_enqueue_confirmation", {
    p_order_id: order.id,
    p_token_hash: hash(token),
    p_origin: process.env.BOOKING_SITE_ORIGIN,
  });
}
export function receiptDeparture(value) {
  const date = new Date(value), timeZone = "Africa/Cairo";
  const clock = new Intl.DateTimeFormat("en-GB", {timeZone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(date);
  const dateOnly = clock === "00:00";
  return new Intl.DateTimeFormat("hu-HU", {timeZone,dateStyle:"long",...(dateOnly?{}:{timeStyle:"short"})}).format(date) +
    (dateOnly ? " · pontos időpont egyeztetéssel" : "");
}
export function receiptPayload(snapshot, token) {
  const date = receiptDeparture(snapshot.starts_at);
  const link = `${snapshot.origin}/foglalas/allapot#booking=${snapshot.order_id}&token=${token}`;
  const itinerary = Array.isArray(snapshot.basket_items) && snapshot.basket_items.length>1 ?
    "\n\nProgramok:\n"+snapshot.basket_items.map(i=>`${i.programName}: ${receiptDeparture(i.startsAt)} · ${i.adults+i.children+i.infants} fő`).join("\n") : "";
  const contact = "https://wa.me/36206185741?text=" + encodeURIComponent(`Szia! A(z) ${snapshot.booking_code} számú foglalásommal kapcsolatban írok.`);
  const airport = snapshot.booking_offers?.airportTransfer ? "\nAz ingyenes oda-vissza reptéri transzferhez küldd el a járat adatait WhatsAppon.\n" : "";
  const cash = snapshot.payment_status === "cash_on_site";
  const shownAmount = (snapshot.total_cents / 100).toFixed(2);
  const amountLine = cash ? (snapshot.transfer_zone === "needs_review" ? "A program ingyenes. A szálloda transzferdíját előre egyeztetjük; az esetleges díj a helyszínen, készpénzben fizetendő." : snapshot.total_cents ? `Szállodai transzfer: ${shownAmount} EUR, a helyszínen készpénzben fizetendő.` : "A program és a szállodai transzfer is ingyenes.") : `Program és transzfer összege: ${shownAmount} EUR`;
  const multi = Array.isArray(snapshot.basket_items) && snapshot.basket_items.length > 1;
  return {
    from: "Hurghada Programok <uzenet@hurghadaprogramok.hu>",
    to: [snapshot.email],
    subject: `Sikeres foglalás – ${snapshot.booking_code}`,
    text: `Kedves ${snapshot.name}!\n\n${cash ? "A heti ajándék Super Safari-foglalásod visszaigazolva." : "A kártyás fizetésed sikeres, a foglalásod visszaigazolva."}\n\nFoglalási szám: ${snapshot.booking_code}\nProgram: ${snapshot.program_name}\nIdőpont: ${date} (egyiptomi helyi idő)\nRésztvevők: ${snapshot.adults} felnőtt, ${snapshot.children} gyermek, ${snapshot.infants} csecsemő\n${amountLine}\nSzálloda: ${snapshot.hotel}${itinerary}${airport}\n\nA pontos transzferidőt a program előtti este 20:00 és 21:00 körül küldjük WhatsAppon, egyiptomi helyi idő szerint. Ha a transzfer külön egyeztetést igényel, WhatsAppon keresünk.\n\nWhatsApp: +36 20 618 5741\n${contact}\n\nFoglalás megtekintése:\n${link}\n\nA link személyes hozzáférést biztosít a foglalásodhoz; ne oszd meg. ${cash ? "A heti ajándék hely csak a megjelölt indulásra érvényes." : multi ? "Ha bármelyik program időpontját módosítanád, írj WhatsAppon a foglalási szám megadásával, legalább 24 órával az érintett program indulása előtt." : "Az időpont a program kezdete előtt legalább 24 órával módosítható."}\n\nAz elfogadott feltételek (${snapshot.terms_version}):\n${snapshot.cancellation_terms}\n\nHurghada Programok`,
  };
}
export async function deliverConfirmation(orderId) {
  if (!process.env.RESEND_API_KEY) {
    await exception(orderId, "CONFIRMATION_EMAIL_NOT_CONFIGURED");
    return;
  }
  const job = await rpc("booking_claim_email", { p_order_id: orderId });
  if (!job) return;
  try {
    const order = await oneOrder(orderId);
    if (
      !order ||
      order.booking_status !== "confirmed" ||
      !["paid","cash_on_site"].includes(order.payment_status)
    ) {
      await db(`booking_email_outbox?order_id=eq.${orderId}`, {
        method: "PATCH",
        body: { state: "needs_review", lease_until: null },
      });
      await exception(orderId, "RECEIPT_SUPPRESSED_STATE_CHANGED");
      return;
    }
    const token = tokenFor(orderId);
    if (hash(token) !== job.token_hash)
      throw new Error("Receipt token secret changed");
    // Freeze the provider payload before HTTP so code changes cannot alter retries.
    const payload = await rpc("booking_freeze_email_payload", {
      p_order_id: orderId,
      p_payload: receiptPayload(job.snapshot, "__BOOKING_ACCESS_TOKEN__"),
    });
    payload.text = payload.text.replaceAll(
      `#booking=${orderId}&token=__BOOKING_ACCESS_TOKEN__`,
      `#booking=${orderId}&token=${token}`
    );
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `booking-confirmation:${orderId}:v1`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("Email delivery failed");
    const result = await response.json();
    if (!result.id) throw new Error("Missing email id");
    await db(`booking_email_outbox?order_id=eq.${orderId}`, {
      method: "PATCH",
      body: {
        state: "sent",
        provider_id: result.id,
        sent_at: new Date().toISOString(),
        lease_until: null,
      },
    });
  } catch {
    await db(`booking_email_outbox?order_id=eq.${orderId}`, {
      method: "PATCH",
      body: { state: "pending", lease_until: null },
    });
    await exception(orderId, "CONFIRMATION_EMAIL_RETRY_REQUIRED");
  }
}
