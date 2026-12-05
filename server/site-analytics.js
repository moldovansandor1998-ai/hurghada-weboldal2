import { analyticsPaths } from "./site-analytics-paths.js";
import { respond, rpc } from "./booking-runtime.js";

const paths = new Set(analyticsPaths);
const sources = new Set(["Facebook", "Instagram", "Google", "TikTok", "WhatsApp", "Bing", "YouTube", "Egyéb weboldal", "Közvetlen / ismeretlen"]);
const allowedOrigins = new Set(["https://www.hurghadaprogramok.hu", "https://hurghadaprogramok.hu"]);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export function analyticsDevice(ua = "") {
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)) return "tablet";
  if (/Mobile|iPhone|Android/i.test(ua)) return "mobile";
  if (/Windows|Macintosh|Linux|ChromeOS|CrOS/i.test(ua)) return "desktop";
  return "unknown";
}

export function analyticsInput(req) {
  const body = req.body;
  if (process.env.VERCEL_ENV === "preview" || !allowedOrigins.has(req.headers.origin)
    || (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
    || !req.headers["content-type"]?.startsWith("application/json")) return null;
  const ua = req.headers["user-agent"] ?? "";
  if (!ua || /bot\b|crawler|spider|headless|facebookexternalhit|preview|lighthouse/i.test(ua)) return null;
  if (!body || typeof body !== "object" || Array.isArray(body) || JSON.stringify(body).length > 380
    || typeof body.id !== "string" || !uuid.test(body.id) || typeof body.visit !== "string" || !uuid.test(body.visit)
    || !paths.has(body.path) || !sources.has(body.source) || !Number.isInteger(body.seconds)
    || body.seconds < 0 || body.seconds > 1800 || typeof body.open !== "boolean" || typeof body.whatsapp !== "boolean") return null;
  const country = req.headers["x-vercel-ip-country"];
  return { p_id: body.id, p_visit: body.visit, p_path: body.path, p_source: body.source,
    p_country: typeof country === "string" && /^[A-Z]{2}$/.test(country) ? country : "ZZ",
    p_device: analyticsDevice(ua), p_seconds: body.seconds, p_whatsapp: body.whatsapp, p_open: body.open };
}

export async function recordSiteAnalytics(req, res) {
  if (req.method !== "POST") return respond(res, 405, { ok: false });
  const input = analyticsInput(req);
  if (!input) return respond(res, 400, { ok: false });
  try {
    await rpc("site_analytics_record", input);
    return respond(res, 200, { ok: true });
  } catch (error) {
    console.warn("Analytics collection temporarily unavailable", error?.name);
    return respond(res, 503, { ok: false });
  }
}

export async function summarizeSiteAnalytics(req, res) {
  const days = Number(req.query?.days ?? 30);
  if (![7, 30, 90].includes(days)) return respond(res, 400, { error: "Nem támogatott időszak." });
  try {
    return respond(res, 200, await rpc("site_analytics_summary", { p_days: days }));
  } catch (error) {
    console.warn("Analytics summary temporarily unavailable", error?.name);
    return respond(res, 503, { error: "A látogatottsági adatok most nem elérhetők." });
  }
}
