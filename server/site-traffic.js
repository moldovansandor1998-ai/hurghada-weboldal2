import { analyticsPaths } from "./site-analytics-paths.js";
const paths = new Set(analyticsPaths);

const platforms = [
  [/^(facebook|fb|fbads|meta)$/, 'Facebook'],
  [/^(instagram|ig)$/, 'Instagram'],
  [/^(google|googleads)$/, 'Google'],
  [/^tiktok$/, 'TikTok'],
  [/^(whatsapp|wa)$/, 'WhatsApp'],
  [/^(bing|microsoft)$/, 'Bing'],
  [/^(youtube|youtu\.be)$/, 'YouTube'],
]
export function classifySource(href, referrer) {
  const url = new URL(href)
  const utm = url.searchParams.get('utm_source')?.slice(0, 32).toLowerCase() || ''
  const tagged = platforms.find(([pattern]) => pattern.test(utm))
  if (tagged) return tagged[1]
  if (url.searchParams.has('gclid') || url.searchParams.has('gbraid') || url.searchParams.has('wbraid')) return 'Google'
  if (url.searchParams.has('ttclid')) return 'TikTok'
  try {
    const host = new URL(referrer).hostname.toLowerCase()
    if (host === url.hostname || /^(www\.)?hurghadaprogramok\.hu$/.test(host)) return 'Belső oldal'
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

export function analyticsDevice(ua = "") {
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)) return "tablet";
  if (/Mobile|iPhone|Android/i.test(ua)) return "mobile";
  if (/Windows|Macintosh|Linux|ChromeOS|CrOS/i.test(ua)) return "desktop";
  return "unknown";
}

export function publicTrafficRequest(request) {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  if (url.hostname !== "www.hurghadaprogramok.hu" || !paths.has(url.pathname)) return null;
  const h = request.headers;
  const dest = h.get("sec-fetch-dest");
  const mode = h.get("sec-fetch-mode");
  if ((dest && dest !== "document") || (mode && mode !== "navigate")) return null;
  if (!dest && !h.get("accept")?.includes("text/html")) return null;
  if (/prefetch|prerender|preview/i.test([h.get("sec-purpose"),h.get("purpose"),h.get("x-purpose")].join(" "))) return null;
  const ua = h.get("user-agent") || "";
  if (/bot\b|crawler|spider|headless|facebookexternalhit|preview|lighthouse|monitor|uptime/i.test(ua)) return null;
  const country = h.get("x-vercel-ip-country") || "";
  return {
    p_path:url.pathname,
    p_source:classifySource(url.href,h.get("referer") || ""),
    p_country:/^[A-Z]{2}$/.test(country) ? country : "ZZ",
    p_device:analyticsDevice(ua),
  };
}
