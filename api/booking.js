import {
  parseSelection,
  parseCheckout,
  calculateQuote,
  fail,
  hash,
  uuid,
} from "../server/booking-core.js";
import {
  config as bookingConfig,
  db,
  rpc,
  createCheckout,
  authorizedOrder,
  publicOrder,
  respond,
  handleError,
  enforceOrigin,
} from "../server/booking-runtime.js";
export const config = { api: { bodyParser: { sizeLimit: "16kb" } } };
export default async function handler(req, res) {
  try {
    const action = req.query?.action;
    if (req.method === "GET" && action === "catalog") {
      let c;
      try {
        c = bookingConfig({ payment: true, checkout: true });
      } catch {
        return respond(res, 200, {
          configured: false,
          enabled: false,
          programs: [],
        });
      }
      const programs = await db(
        "booking_programs?enabled=eq.true&order=name.asc",
        {},
        c
      );
      return respond(res, 200, {
        configured: true,
        enabled: true,
        programs: programs.filter(p => !p.slug.endsWith("-repulovel")).map(p => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          currency: "EUR",
          adultPriceCents: p.adult_price_cents,
          childPriceCents: p.child_price_cents,
          infantPriceCents: p.infant_price_cents,
          childLabel: p.child_label,
          infantLabel: p.infant_label,
          operatingWeekdays: p.operating_weekdays,
          departureTimes: p.departure_times,
          cancellationTerms: p.cancellation_terms,
          termsVersion: p.terms_version,
          bookingLeadMinutes: Math.max(p.booking_lead_minutes, /(?:mahmya-island|.*-repulovel)$/.test(p.slug) ? 4320 : 840),
        })),
      });
    }
    if (req.method === "GET" && action === "availability") {
      if (!uuid(req.query.programId))
        fail(400, "INVALID_PROGRAM", "Érvénytelen program.");
      const p = (
        await db(
          `booking_programs?id=eq.${req.query.programId}&enabled=eq.true&limit=1`
        )
      )?.[0];
      if (!p || p.slug?.endsWith("-repulovel")) fail(404, "PROGRAM_UNAVAILABLE", "A program nem elérhető.");
      return respond(res, 200, {
        operatingWeekdays: p.operating_weekdays,
        departureTimes: p.departure_times,
        timezone: "Africa/Cairo",
      });
    }
    if (req.method === "GET" && action === "status")
      return respond(res, 200, publicOrder(await authorizedOrder(req)));
    if (req.method !== "POST")
      fail(405, "METHOD_NOT_ALLOWED", "Nem támogatott művelet.");
    enforceOrigin(req);
    if (JSON.stringify(req.body || {}).length > 16384)
      fail(413, "TOO_LARGE", "Túl nagy kérés.");
    if (action === "quote") {
      bookingConfig({ payment: true, checkout: true });
      const selection = parseSelection(req.body);
      const startsAt = await rpc("booking_validate_schedule", {
        p_program_id: selection.programId,
        p_date: selection.excursionDate,
        p_time: selection.departureTime,
      });
      const p = (
        await db(
          `booking_programs?id=eq.${selection.programId}&enabled=eq.true&limit=1`
        )
      )?.[0];
      if (!p || p.slug?.endsWith("-repulovel")) fail(404, "PROGRAM_UNAVAILABLE", "A program nem elérhető.");
      return respond(res, 200, {
        ...calculateQuote(p, selection),
        startsAt,
        termsVersion: p.terms_version,
        cancellationTerms: p.cancellation_terms,
      });
    }
    if (action === "checkout") {
      const c = bookingConfig({ payment: true, checkout: true });
      const input = parseCheckout(req.body);
      const { statusToken, ...request } = input;
      const order = await rpc("booking_reserve", {
        p_request: request,
        p_request_hash: hash(JSON.stringify(request)),
        p_token_hash: hash(statusToken),
        p_client_hash: hash(
          `${c.rateSecret}:${req.headers["x-vercel-forwarded-for"] || req.socket?.remoteAddress || "unknown"}`
        ),
      });
      const ready = await createCheckout(order, c);
      return respond(res, 200, { ...publicOrder(ready), statusToken });
    }
    if (action === "reschedule") {
      const order = await authorizedOrder(req);
      const { excursionDate, departureTime } = req.body || {};
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(excursionDate || "") ||
        !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(departureTime || "")
      )
        fail(400, "INVALID_DATE", "Érvénytelen időpont.");
      const updated = await rpc("booking_reschedule", {
        p_order_id: order.id,
        p_token_hash: order.status_token_hash,
        p_date: excursionDate,
        p_time: departureTime,
      });
      return respond(res, 200, publicOrder(updated));
    }
    fail(404, "NOT_FOUND", "Ismeretlen művelet.");
  } catch (error) {
    return handleError(res, error);
  }
}
