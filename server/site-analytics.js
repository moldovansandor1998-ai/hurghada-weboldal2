import { respond, rpc } from "./booking-runtime.js";

export async function summarizeSiteAnalytics(req, res) {
  const days = Number(req.query?.days ?? 30);
  if (![7, 30, 90].includes(days)) return respond(res, 400, { error: "Nem támogatott időszak." });
  try {
    return respond(res, 200, await rpc("site_traffic_summary", { p_days: days }));
  } catch (error) {
    console.warn("Analytics summary temporarily unavailable", error?.name);
    return respond(res, 503, { error: "A látogatottsági adatok most nem elérhetők." });
  }
}
