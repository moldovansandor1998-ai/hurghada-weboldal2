export const choicesKey = 'hp-stats-choice-v1'
export const visitKey = 'hp-stats-visit-v1'
const consentLifetime = 180 * 86400000
const visitLifetime = 30 * 60000
type Decision = 'allow' | 'deny'
export type AnalyticsChoice = Decision | null
export type AnalyticsVisit = { id: string; touched: number; source: string }

export function savedChoice(): AnalyticsChoice {
  try {
    const item = JSON.parse(localStorage.getItem(choicesKey) || '{}')
    return (item.choice === 'allow' || item.choice === 'deny') && item.expires > Date.now()
      ? item.choice : null
  } catch { return null }
}
export function saveChoice(choice: Decision) {
  try { localStorage.setItem(choicesKey, JSON.stringify({ choice, expires: Date.now() + consentLifetime })) } catch { /* browser storage disabled */ }
  if (choice === 'deny') {
    try { sessionStorage.removeItem(visitKey) } catch { /* unavailable */ }
  }
}
const platforms: [RegExp, string][] = [
  [/^(facebook|fb|fbads|meta)$/, 'Facebook'],
  [/^(instagram|ig)$/, 'Instagram'],
  [/^(google|googleads)$/, 'Google'],
  [/^tiktok$/, 'TikTok'],
  [/^(whatsapp|wa)$/, 'WhatsApp'],
  [/^(bing|microsoft)$/, 'Bing'],
  [/^(youtube|youtu\.be)$/, 'YouTube'],
]
export function classifySource(href: string, referrer: string) {
  const url = new URL(href)
  const utm = url.searchParams.get('utm_source')?.slice(0, 32).toLowerCase() || ''
  const tagged = platforms.find(([pattern]) => pattern.test(utm))
  if (tagged) return tagged[1]
  if (url.searchParams.has('gclid') || url.searchParams.has('gbraid') || url.searchParams.has('wbraid')) return 'Google'
  if (url.searchParams.has('ttclid')) return 'TikTok'
  try {
    const host = new URL(referrer).hostname.toLowerCase()
    if (host === url.hostname || /^(www\.)?hurghadaprogramok\.hu$/.test(host)) return 'Közvetlen / ismeretlen'
    if (/(^|\.)instagram\.com$/.test(host)) return 'Instagram'
    if (/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/.test(host)) return 'Facebook'
    if (/(^|\.)google\.(?:[a-z]{2,3}|com\.[a-z]{2}|co\.[a-z]{2})$/.test(host)) return 'Google'
    if (/(^|\.)tiktok\.com$/.test(host)) return 'TikTok'
    if (/(^|\.)(wa\.me|whatsapp\.com)$/.test(host)) return 'WhatsApp'
    if (/(^|\.)bing\.com$/.test(host)) return 'Bing'
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return 'YouTube'
    return url.searchParams.has('fbclid') ? 'Facebook' : 'Egyéb weboldal'
  } catch { return url.searchParams.has('fbclid') ? 'Facebook' : 'Közvetlen / ismeretlen' }
}
let current: AnalyticsVisit | undefined
export function getVisit(): AnalyticsVisit {
  const now = Date.now()
  if (!current) {
    try {
      const item = JSON.parse(sessionStorage.getItem(visitKey) || 'null') as AnalyticsVisit | null
      if (item?.id && typeof item.touched === 'number' && typeof item.source === 'string') current = item
    } catch { /* count this tab without storage */ }
  }
  if (!current || now - current.touched >= visitLifetime)
    current = { id: crypto.randomUUID(), touched: now, source: classifySource(location.href, document.referrer) }
  touchVisit(current, now)
  return current
}
export function touchVisit(visit: AnalyticsVisit, now = Date.now()) {
  if (current !== visit) return
  visit.touched = now
  try { sessionStorage.setItem(visitKey, JSON.stringify(visit)) } catch { /* unavailable */ }
}
export function forgetVisit() { current = undefined }
