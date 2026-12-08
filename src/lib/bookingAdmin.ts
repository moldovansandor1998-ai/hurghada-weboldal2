import { programs as sitePrograms } from "@/data/programs";
import { localizeProgram } from "@/lib/i18n";

/** Preserve exact cents; never turn an unset child rate into a free ticket. */
export function parseEuroCents(value: string, optional = false): number | null {
  const normalized = value.trim();
  if (!normalized && optional) return null;
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(normalized)) {
    throw new Error(
      "Az ár nemnegatív szám legyen, legfeljebb két tizedesjeggyel."
    );
  }
  const cents = Math.round(Number(normalized.replace(",", ".")) * 100);
  if (!Number.isSafeInteger(cents)) throw new Error("Az összeg túl nagy.");
  return cents;
}

export const bookingWeekdays = [
  { value: 1, label: "Hétfő" },
  { value: 2, label: "Kedd" },
  { value: 3, label: "Szerda" },
  { value: 4, label: "Csütörtök" },
  { value: 5, label: "Péntek" },
  { value: 6, label: "Szombat" },
  { value: 0, label: "Vasárnap" },
];

/** Unknown schedules stay empty instead of silently becoming daily. */
export function defaultOperatingWeekdays(availability: string): number[] {
  if (/minden nap|naponta/i.test(availability)) {
    return bookingWeekdays.map(day => day.value);
  }
  const normalized = availability.toLocaleLowerCase("hu");
  return bookingWeekdays
    .filter(day => normalized.includes(day.label.toLocaleLowerCase("hu")))
    .map(day => day.value);
}

type PartnerTrip = {
  programName: string; slug?: string; startsAt: string; adults: number; children: number; infants: number;
};
type PartnerCustomer = { name?: string; hotel?: string; room?: string; roomPending?: boolean; phone?: string };

const partnerNameOverrides: Record<string, string> = {
  "ozirea-vip": "Ozirea VIP – Premium Island Trip",
  "dolphin-house-scuba-diving": "Dolphin House + Scuba Diving (1 Dive)",
};
const partnerName = (program: (typeof sitePrograms)[number]) =>
  partnerNameOverrides[program.id] ?? localizeProgram(program, "en").name;

const oneLine = (value: string | undefined) => (value ?? "").replace(/\s+/g, " ").trim();

/** Partner-only draft: no billing information or unconfirmed pickup time. */
export function paidPartnerDraft(trip: PartnerTrip, customer: PartnerCustomer = {}, now = new Date()) {
  const date = new Date(trip.startsAt);
  const timeZone = "Africa/Cairo";
  const parts = (d: Date) => Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(d).map(x => [x.type, x.value]));
  let when = "[Confirm date]";
  if (Number.isFinite(date.getTime())) {
    const today = parts(now);
    const localTomorrow = new Date(Date.UTC(Number(today.year),Number(today.month)-1,Number(today.day)+1));
    const ymd = parts(date);
    const tomorrow = localTomorrow.toISOString().slice(0,10) === [ymd.year,ymd.month,ymd.day].join("-");
    const absolute = new Intl.DateTimeFormat("en-GB",{timeZone,day:"numeric",month:"short",year:"numeric"}).format(date);
    when = tomorrow ? "tomorrow, " + absolute : absolute;
  }
  const people = trip.adults + trip.children + trip.infants;
  const catalogProgram = sitePrograms.find(p => p.id === trip.slug)
    ?? sitePrograms.find(p => p.name === trip.programName || partnerName(p) === trip.programName);
  const englishName = catalogProgram ? partnerName(catalogProgram) : "[Add excursion name in English]";
  return [
    "(code 40)",
    oneLine(englishName) + " " + when,
    oneLine(customer.hotel) || "[Confirm hotel]",
    "Room:" + (customer.roomPending ? "" : oneLine(customer.room)),
    people + (people === 1 ? " person" : " persons"),
    oneLine(customer.name) || "[Add booking name]",
    ...(people > 1 ? ["[Add other guest names if required]"] : []),
    oneLine(customer.phone) || "[Add phone number]",
  ].join("\n");
}

/** Prefer the business app on Android without falling back to personal WhatsApp.
 * Use standard click-to-chat on platforms without Android package intents. */
export function bookingWhatsAppLink(phone: string, bookingCode: string, android: boolean) {
  if (!/^[+][1-9]\d{7,14}$/.test(phone)) return null;
  const digits = phone.slice(1);
  const text = encodeURIComponent("Szia! A(z) " + bookingCode + " számú foglalással kapcsolatban írok.");
  if (!android) return "https://wa.me/" + digits + "?text=" + text;
  const businessApp = "com.whatsapp.w4b";
  const fallback = encodeURIComponent("https://play.google.com/store/apps/details?id=" + businessApp);
  return "intent://send?phone=" + digits + "&text=" + text
    + "#Intent;scheme=whatsapp;package=" + businessApp + ";S.browser_fallback_url=" + fallback + ";end";
}

// Ordering is presentation-only: completion and partner drafts use the stored basket index.
export function chronologicalBookingItems<T extends { startsAt: string }>(items: readonly T[]) {
  return items
    .map((item, index) => {
      const parsed = Date.parse(item.startsAt);
      return { item, index, timestamp: Number.isFinite(parsed) ? parsed : Infinity };
    })
    .sort((a, b) => a.timestamp === b.timestamp ? a.index - b.index : a.timestamp - b.timestamp);
}
