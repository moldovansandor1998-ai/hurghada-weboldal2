const DAY = 86400000;
const FIRST_THURSDAY = Date.UTC(2026, 11, 17);
const timeZone = 'Africa/Cairo';
const format = new Intl.DateTimeFormat('en-GB', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});

function parts(ms) {
  return Object.fromEntries(format.formatToParts(ms).map(({type, value}) => [type, Number(value)]));
}
function asUtc({year, month, day, hour, minute, second}) {
  return Date.UTC(year, month - 1, day, hour, minute, second);
}
function cairoInstant(day, hour) {
  const d = new Date(day);
  const nominal = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour);
  let real = nominal;
  for (let i = 0; i < 3; i++) {
    const drift = nominal - asUtc(parts(real));
    if (!drift) return real;
    real += drift;
  }
  throw new Error('Invalid Cairo local time');
}

export function weeklySafariWindow(now = Date.now()) {
  const {year, month, day} = parts(now);
  const localDay = Date.UTC(year, month - 1, day);
  const thursday = Math.max(FIRST_THURSDAY, localDay - ((new Date(localDay).getUTCDay() + 3) % 7) * DAY);
  const opensAt = cairoInstant(thursday, 14);
  const closesAt = opensAt + 20 * 60000;
  const dateKey = new Date(thursday + DAY).toISOString().slice(0, 10);
  return {
    phase: now < opensAt ? 'upcoming' : now < closesAt ? 'open' : 'closed',
    timeZone,
    opensAt, closesAt, dateKey,
    startsAt: cairoInstant(thursday + DAY, 14),
    nextOpensAt: cairoInstant(thursday + 7 * DAY, 14),
  };
}