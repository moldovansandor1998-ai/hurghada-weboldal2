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
