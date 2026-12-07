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
  programName: string; startsAt: string; adults: number; children: number; infants: number;
};
type PartnerCustomer = { name?: string; hotel?: string; room?: string; roomPending?: boolean; phone?: string };

const oneLine = (value: string | undefined) => (value ?? "").replace(/\s+/g, " ").trim();

/** A draft only; an operator supplies any partner code, guest names or pickup time
 * we don't have. An online-paid order never tells the partner to collect again. */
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
  return [
    "(code [add partner code])",
    oneLine(trip.programName) + " " + when,
    oneLine(customer.hotel) || "[Confirm hotel]",
    "Room:" + (customer.roomPending ? "[to be confirmed]" : oneLine(customer.room) || "[to be confirmed]"),
    people + (people === 1 ? " person" : " persons"),
    oneLine(customer.name) || "[Add booking name]",
    ...(people > 1 ? ["[Add other guest names if required]"] : []),
    oneLine(customer.phone) || "[Add phone number]",
    "Collect 0€ (paid online)",
  ].join("\n");
}
