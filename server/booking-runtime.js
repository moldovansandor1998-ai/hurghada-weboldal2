import {
  BookingError,
  fail,
  hash,
  API_VERSION,
  verifyPayment,
  checkoutBody,
  validToken,
  uuid,
} from "./booking-core.js";
export function config({ payment = false, checkout = false } = {}) {
  const c = {
    url: process.env.SUPABASE_URL,
    key: process.env.SUPABASE_SERVICE_ROLE_KEY,
    origin: process.env.BOOKING_SITE_ORIGIN,
    apiKey: process.env.WHOP_API_KEY,
    accountId: process.env.WHOP_ACCOUNT_ID,
    webhookSecret: process.env.WHOP_WEBHOOK_SECRET,
    rateSecret: process.env.BOOKING_RATE_LIMIT_SECRET,
  };
  if (!c.url || !c.key)
    fail(
      503,
      "NOT_CONFIGURED",
      "Az online foglalás beállítása folyamatban van."
    );
  if (checkout && (process.env.BOOKING_PAYMENTS_ENABLED !== "true" || process.env.VERCEL_ENV === "preview"))
    fail(
      503,
      "PAYMENTS_DISABLED",
      "Az online kártyás fizetés még nem elérhető."
    );
  if (payment && (!c.origin || !c.apiKey || !c.accountId || !c.webhookSecret))
    fail(
      503,
      "PAYMENTS_DISABLED",
      "Az online kártyás fizetés még nem elérhető."
    );
  if (
    checkout &&
    (!c.rateSecret ||
      !process.env.BOOKING_RECEIPT_TOKEN_SECRET ||
      process.env.BOOKING_RECEIPT_TOKEN_SECRET.length < 32 ||
      !process.env.RESEND_API_KEY)
  )
    fail(
      503,
      "NOT_CONFIGURED",
      "Az online foglalás beállítása folyamatban van."
    );
  if (
    c.origin &&
    (new URL(c.origin).protocol !== "https:" ||
      new URL(c.origin).origin !== c.origin)
  )
    fail(
      503,
      "NOT_CONFIGURED",
      "Az online foglalás beállítása folyamatban van."
    );
  return c;
}
export async function db(
  path,
  { method = "GET", body, prefer = "return=representation" } = {},
  c = config()
) {
  const r = await fetch(`${c.url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: c.key,
      Authorization: `Bearer ${c.key}`,
      "Content-Type": "application/json",
      Prefer: prefer,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(10000),
  });
  const text = await r.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error("Database invalid response");
  }
  if (!r.ok) {
    const known = [
      "CHECKOUT_EXPIRED",
      "PRICE_CHANGED",
      "COUPON_UNAVAILABLE",
      "IDEMPOTENCY_CONFLICT",
      "RATE_LIMIT",
      "PROGRAM_UNAVAILABLE",
      "DATE_UNAVAILABLE",
      "RATE_UNAVAILABLE",
      "TERMS_CHANGED",
      "INVALID_COUNTS",
      "INVALID_ZONE",
      "CHANGE_NOT_ALLOWED",
      "NOT_FOUND",
    ];
    const code = known.find(code => data?.message?.includes(code));
    if (code)
      fail(
        code === "RATE_LIMIT" ? 429 : code === "NOT_FOUND" ? 404 : 409,
        code,
        code === "TERMS_CHANGED"
          ? "A feltételek változtak. Frissítsd az oldalt."
          : code === "COUPON_UNAVAILABLE" ? "A kupon nem érvényes vagy másik foglalásnál van használatban." : "A kért művelet nem lehetséges. Ellenőrizd az adatokat."
      );
    throw new Error(`Database error ${r.status} ${data?.code || ""}`);
  }
  return data;
}
export const rpc = (name, body) => db(`rpc/${name}`, { method: "POST", body });
export async function whop(
  path,
  { method = "GET", body, idempotencyKey } = {},
  c = config({ payment: true })
) {
  const r = await fetch(`https://api.whop.com/api/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${c.apiKey}`,
      "Content-Type": "application/json",
      "Api-Version-Date": API_VERSION,
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(12000),
  });
  if (method === "DELETE" && r.status === 404) return null; // A previously deleted link stays disabled.
  if (!r.ok) throw new Error(`Provider request failed: ${r.status}`);
  return r.status === 204 ? null : r.json();
}
export const oneOrder = async id =>
  (await db(`booking_orders?id=eq.${encodeURIComponent(id)}&limit=1`))?.[0];
export async function authorizedOrder(req) {
  const token = String(req.headers.authorization || "").replace(/^Bearer /, "");
  if (!validToken(token)) fail(404, "NOT_FOUND", "A foglalás nem található.");
  const id = req.query?.bookingId || req.body?.bookingId;
  const key = req.query?.idempotencyKey;
  if (!uuid(id) && !uuid(key))
    fail(404, "NOT_FOUND", "A foglalás nem található.");
  const order = (
    await db(
      `booking_orders?${uuid(id) ? "id" : "idempotency_key"}=eq.${encodeURIComponent(uuid(id) ? id : key)}&or=(status_token_hash.eq.${hash(token)},receipt_token_hash.eq.${hash(token)})&limit=1`
    )
  )?.[0];
  if (!order) fail(404, "NOT_FOUND", "A foglalás nem található.");
  return order;
}
export function publicOrder(order) {
  return {
    bookingId: order.id,
    bookingStatus: order.booking_status,
    paymentStatus: order.payment_status,
    ...(order.payment_status === "cash_on_site" ? {transferPending: order.transfer_zone === "needs_review"} : {}),
    bookingCode: order.booking_code,
    totalCents: order.total_cents,
    currency: "EUR",
    startsAt: order.starts_at,
    programName: order.program_name,
    programId: order.program_id,
    excursionDate: new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(order.starts_at)),
    departureTime: new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Cairo",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(order.starts_at)),
    termsVersion: order.terms_version,
    canReschedule:
      (order.basket_items?.length ?? 0) <= 1 &&
      order.booking_status === "confirmed" &&
      order.payment_status === "paid" &&
      Date.parse(order.starts_at) - Date.now() >= 86400000,
    checkoutUrl:
      order.payment_status !== "paid" &&
      !order.checkout_disabled_at &&
      Date.parse(order.checkout_expires_at) > Date.now()
        ? order.checkout_url
        : null,
    checkoutExpiresAt: order.checkout_expires_at,
    checkoutDisabled: !!order.checkout_disabled_at,
    canStartNewBooking:
      (order.booking_status === "cancelled" && !order.checkout_started_at) ||
      (order.booking_status === "confirmed" &&
        order.payment_status === "paid") ||
      (order.payment_status === "refunded" && !!order.checkout_disabled_at),
  };
}
export async function exception(orderId, reason, paymentId = null) {
  await db("booking_exceptions?on_conflict=order_id,reason,payment_id", {
    method: "POST",
    prefer: "resolution=ignore-duplicates,return=minimal",
    body: { order_id: orderId, reason, payment_id: paymentId },
  });
}
export function matchesCheckout(result, c, totalCents) {
  let url;
  try { url = new URL(result.purchase_url); } catch { return false; }
  const methods = result.effective_payment_method_configuration;
  return result.account_id === c.accountId &&
    result.mode === "payment" &&
    /^ch_[A-Za-z0-9]+$/.test(result.id) &&
    /^plan_[A-Za-z0-9]+$/.test(result.variant?.id) &&
    result.variant.billing_type === "one_time" &&
    result.variant.currency === "eur" &&
    Math.round(result.variant.initial_price * 100) === totalCents &&
    result.variant.adaptive_pricing_enabled === false &&
    url.protocol === "https:" && url.hostname === "whop.com" &&
    methods?.include_platform_defaults === false &&
    Array.isArray(methods.enabled) &&
    methods.enabled.length === 1 && methods.enabled[0] === "card";
}
export async function createCheckout(order, c, { recovery = false } = {}) {
  if (order.checkout_id) return order;
  if (
    order.payment_status !== "pending" ||
    (!recovery && Date.parse(order.checkout_expires_at) <= Date.now())
  )
    fail(
      409,
      "CHECKOUT_EXPIRED",
      "A fizetési munkamenet lejárt. Kérj ellenőrzést WhatsAppon, mielőtt új foglalást indítasz."
    );
  order = await rpc("booking_start_checkout", {
    p_order_id: order.id,
    p_body: checkoutBody(order, c),
  });
  // Provider idempotency expires after 24h. Never create another chargeable link
  // for an uncertain old attempt, even if an operator extends local timestamps.
  if (Date.now() - Date.parse(order.checkout_started_at) >= 23 * 3600000) {
    await exception(order.id, "CHECKOUT_RECOVERY_REQUIRED");
    fail(
      409,
      "RECOVERY_REQUIRED",
      "A korábbi fizetési kísérlet ellenőrzést igényel."
    );
  }
  let result = await whop(
    "checkout_configurations",
    {
      method: "POST",
      body: order.checkout_request,
      idempotencyKey: `booking-checkout:${order.id}`,
    },
    c
  );
  if (
    !/^plan_[A-Za-z0-9]+$/.test(result.variant?.id) ||
    result.account_id !== c.accountId
  )
    throw new Error("Invalid checkout variant");
  // Inline checkout variants inherit adaptive pricing. Disable it before exposing
  // the URL, and ensure the order cannot be multiplied inside hosted checkout.
  await whop(
    `variants/${result.variant.id}`,
    {
      method: "PATCH",
      body: { adaptive_pricing_enabled: false, allow_multiple_quantity: false },
    },
    c
  );
  result = await whop(`checkout_configurations/${result.id}`, {}, c);
  if (!matchesCheckout(result, c, order.total_cents)) {
    await exception(order.id, "CHECKOUT_CONFIGURATION_MISMATCH");
    throw new Error("Provider checkout validation failed");
  }
  return rpc("booking_attach_checkout", {
    p_order_id: order.id,
    p_checkout_id: result.id,
    p_variant_id: result.variant.id,
    p_url: result.purchase_url,
  });
}
export async function applyPayment(paymentId, eventId = null) {
  if (!/^pay_[A-Za-z0-9]+$/.test(paymentId || ""))
    throw new Error("Invalid payment id");
  const c = config({ payment: true });
  const payment = await whop(
    `payments/${encodeURIComponent(paymentId)}`,
    {},
    c
  );
  const id = payment.metadata?.booking_id;
  if (!uuid(id)) return { ignored: true }; // Not an excursion checkout.
  const order = await oneOrder(id);
  if (!order || !order.checkout_id)
    throw new Error("Checkout mapping not persisted yet"); // Retry after checkout commit.
  let state;
  try {
    state = verifyPayment(payment, order, c.accountId);
  } catch {
    await exception(order.id, "PAYMENT_VERIFICATION_MISMATCH", paymentId);
    if (eventId)
      await db(`booking_payment_events?id=eq.${encodeURIComponent(eventId)}`, {
        method: "PATCH",
        body: {
          order_id: order.id,
          error_code: "PAYMENT_VERIFICATION_MISMATCH",
          processed_at: new Date().toISOString(),
        },
      });
    return { review: true };
  }
  const updated = await rpc("booking_apply_payment", {
    p_order_id: order.id,
    p_payment_id: paymentId,
    p_state: state.state,
    p_refunded: state.refunded,
    p_provider_updated_at: state.providerUpdatedAt,
    p_review: state.review,
    p_event_id: eventId,
  });
  if (state.paidAt && updated.payment_id === paymentId) {
    await db(`booking_orders?id=eq.${order.id}&payment_id=eq.${encodeURIComponent(paymentId)}&provider_paid_at=is.null`, {
      method:"PATCH", body:{provider_paid_at:state.paidAt},
    }, c);
  }
  const moneyOnly = value =>
    value
      ? {
          amount: value.amount,
          currency: value.currency,
          decimals: value.decimals,
        }
      : null;
  await db(
    `booking_payment_observations?payment_id=eq.${paymentId}&provider_updated_at=eq.${encodeURIComponent(state.providerUpdatedAt)}`,
    {
      method: "PATCH",
      body: {
        provider_settlement: {
          total: moneyOnly(payment.total),
          amount_after_fees: moneyOnly(payment.amount_after_fees),
          refunded_amount: moneyOnly(payment.refunded_amount),
        },
      },
    }
  );
  return updated;
}
export async function requireAdmin(req) {
  const token = req.headers.authorization;
  if (typeof token !== "string" || !token.startsWith("Bearer "))
    fail(401, "UNAUTHORIZED", "Jelentkezz be.");
  const c = config();
  const r = await fetch(`${c.url}/auth/v1/user`, {
    headers: { apikey: c.key, Authorization: token },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) fail(401, "UNAUTHORIZED", "Lejárt munkamenet.");
  const user = await r.json();
  if (user?.app_metadata?.is_admin !== true)
    fail(403, "FORBIDDEN", "Nincs admin jogosultság.");
  return user;
}
export function respond(res, status, data) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Referrer-Policy", "no-referrer");
  return res.status(status).json(data);
}
export function handleError(res, error) {
  if (error instanceof BookingError)
    return respond(res, error.status, {
      error: error.message,
      code: error.code,
    });
  console.error("Booking operation failed", error?.name || "Error"); // Never log bodies, tokens or provider PII.
  return respond(res, 503, {
    error: "Átmeneti hiba. Ugyanazzal a foglalással próbáld újra.",
    code: "TEMPORARILY_UNAVAILABLE",
  });
}
export function enforceOrigin(req) {
  const origin = req.headers.origin;
  if (origin && origin !== process.env.BOOKING_SITE_ORIGIN)
    fail(403, "ORIGIN_DENIED", "Nem engedélyezett kérés.");
  if (
    req.headers["content-type"] &&
    !req.headers["content-type"].startsWith("application/json")
  )
    fail(415, "JSON_REQUIRED", "JSON required");
}
export async function reconcileOrder(order) {
  if (order.payment_status === "cash_on_site") {
    await db(`booking_orders?id=eq.${order.id}`, {method:"PATCH",body:{reconciled_at:new Date().toISOString()}});
    return order;
  }
  if (
    !order.checkout_started_at &&
    Date.parse(order.checkout_expires_at) <= Date.now()
  )
    order = await rpc("booking_expire_unstarted", { p_order_id: order.id });
  if (
    !order.checkout_id &&
    order.checkout_started_at &&
    Date.now() - Date.parse(order.checkout_started_at) < 23 * 3600000
  )
    order = await createCheckout(order, config({ payment: true }), {
      recovery: true,
    });
  let nextCursor = null;
  if (order.variant_id) {
    const query = new URLSearchParams({
      account_id: config().accountId,
      variant_id: order.variant_id,
      first: "5",
      ...(order.reconciliation_cursor
        ? { after: order.reconciliation_cursor }
        : {}),
    });
    const page = await whop(`payments?${query}`);
    if (!Array.isArray(page.data)) throw new Error("Invalid payments response");
    await Promise.all(page.data.map(payment => applyPayment(payment.id)));
    nextCursor = page.page_info?.has_next_page
      ? page.page_info.end_cursor
      : null;
    if (page.page_info?.has_next_page && !nextCursor)
      throw new Error("Missing payments cursor");
  }
  order = await oneOrder(order.id);
  if (
    order.checkout_id &&
    !order.checkout_disabled_at &&
    (Date.parse(order.checkout_expires_at) <= Date.now() ||
      order.payment_status === "paid")
  ) {
    // Deleting a link is NOT proof no in-flight payment can settle. Late verified
    // payments are still applied; there is no inventory to release or oversell.
    await whop(`checkout_configurations/${order.checkout_id}`, {
      method: "DELETE",
    });
    await db(`booking_orders?id=eq.${order.id}`, {
      method: "PATCH",
      body: {
        checkout_disabled_at: new Date().toISOString(),
        ...(order.payment_status === "paid"
          ? {}
          : { booking_status: "needs_review" }),
      },
    });
    if (order.payment_status !== "paid")
      await exception(order.id, "EXPIRED_CHECKOUT_PAYMENT_REVIEW");
  }
  if (
    !order.checkout_id &&
    order.checkout_started_at &&
    Date.parse(order.checkout_expires_at) <= Date.now()
  )
    await exception(order.id, "CHECKOUT_RECOVERY_REQUIRED");
  await db(`booking_orders?id=eq.${order.id}`, {
    method: "PATCH",
    body: {
      reconciled_at: new Date().toISOString(),
      reconciliation_cursor: nextCursor,
    },
  });
  return oneOrder(order.id);
}
