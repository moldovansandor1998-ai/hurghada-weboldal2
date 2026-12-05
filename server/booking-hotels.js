// Conservatively match audited aliases, never an arbitrary provider's city label.
const hotelGroups = {
  makadi: ['makadi palace', 'makadi palace hotel', 'grand waterworld makadi', 'hotel siva golden bay makadi', 'siva golden bay makadi', 'makadi bay stella garden', 'albatros makadi resort', 'grand hotel makadi bay', 'grand makadi','jaz aquaviva','jaz aquaviva madinat makadi'],
  sahl_hasheesh: ['piramysa hotel sahl hasheesh','pyramisa beach resort sahl hasheesh','pyramisa sahl hasheesh','jaz elite asteria','jaz asteria'],
  safaga: [],
  el_gouna: [],
  hurghada: ['the grand palace','the grand palace hurghada','jaz aquamarine','jaz aquamarine resort','sunrise aqua joy','sunrise aqua joy resort','pickalbatros white beach resort','white beach resort','pickalbatros aqua park resort hurghada','pickalbatros dana beach resort','dana beach resort','pickalbatros jungle aqua park resort','jungle aqua park neverland','jungle aqua park resort','pickalbatros alf leila wa leila resort','alf leila wa leila','pickalbatros aqua vista resort','aqua vista resort'],
};
export const normalizeHotel = name => String(name || '').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const oldZones = new Map(Object.entries(hotelGroups).flatMap(([zone,names])=>names.map(n=>[normalizeHotel(n),zone])));
export function hotelZone(name) {
  const normalized = normalizeHotel(name);
  if (oldZones.has(normalized)) return oldZones.get(normalized);
  // Explicit outlying district only. Hurghada is often the mailing city
  // even for outlying resorts, so its mere presence never means no fee.
  const candidates = [
    ['makadi', /\bmakadi\b/], ['sahl_hasheesh', /\bsahl hash(?:eesh|eish|ish)\b/],
    ['safaga', /\bsafaga\b(?!\s+(?:road|rd)\b)/], ['el_gouna', /\b(?:el|al) gouna\b/],
  ].filter(([, match]) => match.test(normalized));
  return candidates.length === 1 ? candidates[0][0] : 'needs_review';
}
export function normalizeWhatsApp(raw) {
  if (!/^[+\d ().-]{6,40}$/.test(raw)) return null;
  let value = raw.replace(/[ ().-]/g,'');
  if (value.startsWith('00')) value = '+' + value.slice(2);
  else if (/^06(?:[1-9]\d{7,8})$/.test(value)) value = '+36' + value.slice(2);
  else if (/^36[1-9]\d{7,8}$/.test(value)) value = '+' + value;
  else if (/^(?:20|30|31|50|70)\d{7}$/.test(value)) value = '+36' + value;
  return /^\+[1-9]\d{7,14}$/.test(value) ? value : null;
}
