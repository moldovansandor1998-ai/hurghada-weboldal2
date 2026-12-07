import { deliverBookingReminder, deliverLateBookingReminders } from "../server/booking-reminder.js";
import { summarizeSiteAnalytics } from "../server/site-analytics.js";
import { randomUUID, createHash, timingSafeEqual } from "node:crypto";
import { processEvent } from "../server/booking-events.js";
import {
  enqueueConfirmation,
  deliverConfirmation,
} from "../server/booking-email.js";
import { checkoutBody, fail, uuid } from "../server/booking-core.js";
import {
  db,
  rpc,
  whop,
  matchesCheckout,
  config as bookingConfig,
  requireAdmin,
  oneOrder,
  reconcileOrder,
  respond,
  handleError,
  enforceOrigin,
} from "../server/booking-runtime.js";
const text = (value, max, optional = false) => {
  if (optional && (value == null || value === "")) return null;
  if (typeof value !== "string" || !value.trim() || value.length > max)
    fail(400, "INVALID_INPUT", "Ellenőrizd a mezőket.");
  return value.trim();
};
function programInput(p) {
  if (!p || (p.id && !uuid(p.id)))
    fail(400, "INVALID_INPUT", "Érvénytelen program.");
  const result = {
    slug: text(p.slug, 100),
    name: text(p.name, 200),
    enabled: p.enabled === true,
    child_label: text(p.child_label, 100, true),
    infant_label: text(p.infant_label, 100, true),
    whop_product_id: text(p.whop_product_id, 100, true),
    transfer_infants_count: p.transfer_infants_count !== false,
    cancellation_terms: text(p.cancellation_terms, 10000, true),
    terms_version: text(p.terms_version, 100, true),
  };
  if (!/^[a-z0-9-]+$/.test(result.slug))
    fail(400, "INVALID_SLUG", "Érvénytelen programazonosító.");
  for (const key of [
    "adult_price_cents",
    "child_price_cents",
    "infant_price_cents",
  ]) {
    const n = p[key];
    if (key !== "adult_price_cents" && n == null) result[key] = null;
    else if (
      !Number.isSafeInteger(n) ||
      n < (key === "adult_price_cents" ? 1 : 0) ||
      n > 1000000
    )
      fail(400, "INVALID_PRICE", "Érvénytelen ár.");
    else result[key] = n;
  }
  if (
    !Array.isArray(p.operating_weekdays) ||
    !p.operating_weekdays.every(d => Number.isInteger(d) && d >= 0 && d <= 6) ||
    !Array.isArray(p.departure_times) ||
    !p.departure_times.every(
      t => typeof t === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)
    )
  )
    fail(400, "INVALID_SCHEDULE", "Érvénytelen indulási nap vagy idő.");
  result.operating_weekdays = [...new Set(p.operating_weekdays)].sort();
  result.departure_times = [...new Set(p.departure_times)].sort();
  if (
    !Number.isInteger(p.booking_lead_minutes) ||
    p.booking_lead_minutes < 0 ||
    p.booking_lead_minutes > 43200
  )
    fail(400, "INVALID_SCHEDULE", "Érvénytelen foglalási határidő.");
  result.booking_lead_minutes = Math.max(p.booking_lead_minutes, /(?:mahmya-island|.*-repulovel)$/.test(result.slug) ? 4320 : 840);
  if (
    result.enabled &&
    (!result.whop_product_id?.match(/^prod_[A-Za-z0-9]+$/) ||
      !result.cancellation_terms ||
      !result.terms_version ||
      !result.operating_weekdays.length ||
      !result.departure_times.length ||
      (result.child_price_cents !== null && !result.child_label) ||
      (result.infant_price_cents !== null && !result.infant_label))
  )
    fail(
      400,
      "INCOMPLETE_PROGRAM",
      "Aktiválás előtt állítsd be a Whop terméket, időpontokat, korhatárokat és feltételeket."
    );
  return result;
}
function cronAuthorized(req) {
  const secret = process.env.CRON_SECRET;
  const authorization = req.headers.authorization;
  if (!secret || typeof authorization !== "string") return false;
  const hash = s => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(authorization), hash(`Bearer ${secret}`));
}

// Private, no-charge provider smoke check before launch. No bookings, receipts,
// PII, payment submission, or usable checkout URL are emitted to the caller.
async function checkoutSmoke() {
  const c = bookingConfig({ payment: true });
  const [program] = await db("booking_programs?slug=eq.super-safari&select=whop_product_id&limit=1", {}, c);
  if (!/^prod_[A-Za-z0-9]+$/.test(program?.whop_product_id || ""))
    fail(409, "SMOKE_PRODUCT_NOT_READY", "A fizetési próba terméke hiányzik.");
  const id = randomUUID();
  const totalCents = 2534;
  const order = { id, total_cents: totalCents, whop_product_id: program.whop_product_id,
    booking_code: "HP-SERVER-PROBE", program_name: "Private payment readiness check; not a reservation" };
  let checkoutId, step = "create";
  try {
    const created = await whop("checkout_configurations", {
      method: "POST", body: checkoutBody(order, c), idempotencyKey: `booking-smoke:${id}`,
    }, c);
    if (/^ch_[A-Za-z0-9]+$/.test(created.id) && created.account_id === c.accountId)
      checkoutId = created.id;
    if (!checkoutId || !/^plan_[A-Za-z0-9]+$/.test(created.variant?.id))
      fail(502, "SMOKE_CREATE_MISMATCH", "A Whop tesztlink ellenőrzése sikertelen.");
    step = "update";
    await whop(`variants/${created.variant.id}`, {
      method: "PATCH", body: { adaptive_pricing_enabled: false, allow_multiple_quantity: false },
    }, c);
    step = "read";
    const current = await whop(`checkout_configurations/${checkoutId}`, {}, c);
    if (!matchesCheckout(current, c, totalCents))
      fail(502, "SMOKE_PRICE_NOT_VERIFIED", "A fizetési próba összege vagy beállítása eltér.");
    step = "payment_read";
    await whop(`payments?account_id=${encodeURIComponent(c.accountId)}&first=1`, {}, c);
    return { ready: true, currency: "EUR", checkedCents: totalCents, checkoutClosed: true };
  } catch (error) {
    if (error?.code?.startsWith("SMOKE_")) throw error;
    console.warn("BOOKING_SMOKE_PROVIDER_ERROR", step, String(error?.message || "").replace(/[^a-zA-Z0-9 :._-]/g, "").slice(0, 70));
    fail(502,`SMOKE_PROVIDER_${step.toUpperCase()}`,"A fizetési szolgáltató tesztje sikertelen.");
  } finally {
    if (checkoutId) {
      try {
        await whop(`checkout_configurations/${checkoutId}`, { method: "DELETE" }, c);
      } catch {
        console.error("BOOKING_SMOKE_PRIVATE_CLEANUP_FAILED");
        fail(502, "SMOKE_CLEANUP_REQUIRED", "A privát tesztlink lezárása ellenőrzést igényel.");
      }
    }
  }
}
export default async function handler(req, res) {
  try {
    if (["booking-reminder","booking-late-reminder"].includes(req.query?.action)) {
      if (req.method !== "GET" || process.env.VERCEL_ENV !== "production" || !cronAuthorized(req))
        fail(404, "NOT_FOUND", "Az oldal nem található.");
      return respond(res, 200, await (req.query.action==="booking-reminder" ? deliverBookingReminder() : deliverLateBookingReminders()));
    }
    if (req.query?.action === "site-analytics-prune") {
      if (req.method !== "GET" || !cronAuthorized(req)) fail(404, "NOT_FOUND", "Az oldal nem található.");
      await rpc("site_traffic_prune", {});
      return respond(res, 200, { ok: true });
    }
    const maintenance = req.query?.action === "maintenance";
    if (req.query?.action === "checkout-smoke") {
      if (req.method !== "POST" || !cronAuthorized(req) || process.env.BOOKING_PAYMENTS_ENABLED === "true")
        fail(404, "NOT_FOUND", "Az oldal nem található.");
      return respond(res, 200, await checkoutSmoke());
    }
    if (!(maintenance && cronAuthorized(req))) await requireAdmin(req);
    if (req.query?.action === "site-analytics" && req.method === "GET") return summarizeSiteAnalytics(req, res);
    if (maintenance && (req.method === "GET" || req.method === "POST")) {
      const events = await db(
        "booking_payment_events?processed_at=is.null&order=last_attempt_at.asc.nullsfirst&limit=3"
      );
      await Promise.all(events.map(e => processEvent(e.id)));
      const emails = await db(
        "booking_email_outbox?state=in.(pending,sending)&order=created_at.asc&limit=3"
      );
      await Promise.all(emails.map(e => deliverConfirmation(e.order_id)));
      const orders = await db(
        "booking_orders?order=reconciled_at.asc.nullsfirst&limit=3"
      );
      let checked = 0,
        failed = 0;
      await Promise.all(
        orders.map(async order => {
          try {
            const result = await reconcileOrder(order);
            await enqueueConfirmation(result);
            await deliverConfirmation(result.id);
            checked++;
          } catch {
            failed++;
            await db(`booking_orders?id=eq.${order.id}`, {
              method: "PATCH",
              body: { reconciled_at: new Date().toISOString() },
            }).catch(() => {});
          }
        })
      );
      return respond(res, 200, { checked, failed });
    }
    if (req.method === "GET") {
      const columns = "id,booking_code,program_id,program_name,starts_at,adults,children,infants,transfer_zone,customer,basket_items,total_cents,booking_status,payment_status,created_at,provider_paid_at,checkout_expires_at,supplier_cost_cents,accounting_synced_at,fulfillment_checked_items,fulfillment_completed_at";
      const archivePath = `booking_orders?select=${columns}&fulfillment_completed_at=not.is.null&order=fulfillment_completed_at.desc,id.desc`;
      if (req.query?.action === "fulfillment-archive") {
        const offset = Number(req.query.offset ?? 0);
        if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000)
          fail(400, "INVALID_INPUT", "Érvénytelen oldalszám.");
        return respond(res, 200, await db(`${archivePath}&limit=101&offset=${offset}`));
      }
      const [programs, orders, exceptions, archivedOrders] = await Promise.all([
        db("booking_programs?order=name.asc"),
        db(`booking_orders?select=${columns}&fulfillment_completed_at=is.null&order=created_at.desc,id.desc&limit=200`),
        db("booking_exceptions?order=created_at.desc&limit=200"),
        db(`${archivePath}&limit=101`),
      ]);
      return respond(res, 200, { programs, orders, exceptions, archivedOrders });
    }
    if (req.method !== "POST") fail(405, "METHOD_NOT_ALLOWED", "POST required");
    enforceOrigin(req);
    if (req.body?.action === "saveProgram") {
      const p = req.body.program;
      const input = programInput(p);
      const rows = await db(`booking_programs${p.id ? `?id=eq.${p.id}` : ""}`, {
        method: p.id ? "PATCH" : "POST",
        body: input,
      });
      if (!rows?.[0]) fail(404, "NOT_FOUND", "A program nem található.");
      return respond(res, 200, rows[0]);
    }
    if (!uuid(req.body?.orderId))
      fail(400, "INVALID_INPUT", "Érvénytelen foglalás.");
    if (req.body.action === "setItemCompletion") {
      const { orderId, index, completed } = req.body;
      if (!Number.isSafeInteger(index) || index < 0 || index > 10000 || typeof completed !== "boolean")
        fail(400, "INVALID_INPUT", "Érvénytelen programjelölés.");
      const [result] = await rpc("booking_set_item_completion", {
        p_order_id: orderId, p_index: index, p_completed: completed,
      });
      return respond(res, 200, result);
    }
    const order = await oneOrder(req.body.orderId);
    if (!order) fail(404, "NOT_FOUND", "A foglalás nem található.");
    if (req.body.action === "reconcile") {
      const result = await reconcileOrder(order);
      await enqueueConfirmation(result);
      await deliverConfirmation(result.id);
      return respond(res, 200, {
        ok: true,
        bookingStatus: result.booking_status,
        paymentStatus: result.payment_status,
      });
    }
    if (req.body.action === "setSupplierCost") {
      const cost = req.body.supplierCostCents;
      if (!Number.isInteger(cost) || cost < 0 || cost > 10000000)
        fail(400, "INVALID_COST", "Érvénytelen költség.");
      await rpc("booking_set_supplier_cost", {
        p_order_id: order.id,
        p_cost: cost,
      });
      return respond(res, 200, { ok: true });
    }
    fail(400, "INVALID_ACTION", "Ismeretlen művelet.");
  } catch (error) {
    return handleError(res, error);
  }
}
