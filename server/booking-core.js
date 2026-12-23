import { hotelZone, normalizeWhatsApp } from './booking-hotels.js';
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
export const API_VERSION = "2026-12-04-3";
export class BookingError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const fail = (status, code, message) => {
  throw new BookingError(status, code, message);
};
export const hash = value => createHash("sha256").update(value).digest("hex");
export const uuid = value =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
export const validToken = value =>
  typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
export function parseSelection(input) {
  if (
    !input ||
    !uuid(input.programId) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(input.excursionDate || "") ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input.departureTime || "")
  )
    fail(400, "INVALID_SELECTION", "Érvénytelen időpont.");
  const result = {
    programId: input.programId,
    excursionDate: input.excursionDate,
    departureTime: input.departureTime,
  };
  for (const field of ["adults", "children", "infants"]) {
    const n = input[field];
    if (!Number.isInteger(n) || n < (field === "adults" ? 1 : 0) || n > 10000)
      fail(400, "INVALID_COUNTS", "Ellenőrizd a létszámot.");
    result[field] = n;
  }
  if (result.adults + result.children + result.infants > 10000)
    fail(400, "INVALID_COUNTS", "Ellenőrizd a létszámot.");
  const hotel = input.hotelName ?? input.customer?.hotel;
  if (typeof hotel !== "string" || !hotel.trim() || hotel.length > 200 || /[\x00-\x1f]/.test(hotel))
    fail(400, "INVALID_HOTEL", "Írd be a szálloda nevét.");
  result.transferZone = hotelZone(hotel);
  const coupon = input.couponCode;
  if (coupon != null && (typeof coupon !== 'string' || coupon.length > 48 || (coupon.trim() && !/^[A-Z0-9-]{4,48}$/i.test(coupon.trim()))))
    fail(400,"COUPON_UNAVAILABLE","A kupon nem alkalmazható.");
  if (coupon?.trim()) result.couponCode=coupon.trim().toUpperCase();
  return result;
}
export function parseAdditionalSelections(input) {
  const list=input.additionalSelections??[];
  if (!Array.isArray(list)||list.length>7) fail(400,"INVALID_SELECTION","Legfeljebb nyolc program választható.");
  const dates=new Set([input.excursionDate]);
  return list.map(i=>{
    if (!i || typeof i.termsVersion!=="string" || i.termsVersion.length>100) fail(400,"TERMS_REQUIRED","Ellenőrizd a program feltételeit.");
    const {programId,excursionDate,departureTime,adults,children,infants}=parseSelection({...i,hotelName:input.hotelName??input.customer?.hotel,couponCode:null});
    if (dates.has(excursionDate)) fail(400,"INVALID_SELECTION","Egy napra csak egy program foglalható. Válassz különböző napokat.");
    dates.add(excursionDate);
    return {programId,excursionDate,departureTime,adults,children,infants,termsVersion:i.termsVersion};
  });
}
export function parseCheckout(input) {
  const selection = parseSelection(input);
  if (
    !Number.isInteger(input.expectedTotalCents) ||
    input.expectedTotalCents <= 0
  )
    fail(400, "QUOTE_REQUIRED", "Friss árajánlat szükséges.");
  if (!uuid(input.idempotencyKey) || !validToken(input.statusToken))
    fail(400, "INVALID_SESSION", "Indíts új foglalási munkamenetet.");
  if (
    input.termsAccepted !== true ||
    typeof input.termsVersion !== "string" ||
    input.termsVersion.length > 100
  )
    fail(400, "TERMS_REQUIRED", "A foglalási feltételek elfogadása szükséges.");
  const customer = {};
  for (const [key, max] of Object.entries({
    name: 150,
    email: 254,
    phone: 40,
    hotel: 200,
    room: 30,
  })) {
    const value = input.customer?.[key];
    if (
      typeof value !== "string" ||
      value.trim().length > max ||
      (key !== "room" && !value.trim()) ||
      /[\x00-\x1f]/.test(value)
    )
      fail(
        400,
        "INVALID_CUSTOMER",
        "Ellenőrizd az elérhetőséget és a szállodát."
      );
    customer[key] = value.trim();
  }
  customer.roomPending = input.customer?.roomPending === true;
  if (!customer.room && !customer.roomPending)
    fail(400,"INVALID_ROOM","Add meg a szobaszámot, vagy jelezd, hogy később küldöd WhatsAppon.");
  if (customer.roomPending) customer.room = "";
  customer.email = customer.email.toLowerCase();
  customer.phone = normalizeWhatsApp(customer.phone);
  if (input.hotelName != null && input.hotelName.trim() !== customer.hotel) fail(400, "INVALID_HOTEL", "A szálloda neve megváltozott.");
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email) ||
    !customer.phone
  )
    fail(400, "INVALID_CONTACT", "Érvénytelen e-mail-cím vagy telefonszám.");
  return {
    ...selection,
    additionalSelections:parseAdditionalSelections(input),
    customer,
    expectedTotalCents: input.expectedTotalCents,
    termsAccepted: true,
    termsVersion: input.termsVersion,
    idempotencyKey: input.idempotencyKey,
    statusToken: input.statusToken,
  };
}
export function calculateQuote(program, selection, discount = 0) {
  const lines = [];
  for (const [count, rate, label] of [
    ["adults", "adult_price_cents", "Felnőtt"],
    ["children", "child_price_cents", program.child_label || "Gyermek"],
    ["infants", "infant_price_cents", program.infant_label || "Csecsemő"],
  ]) {
    if (selection[count] && !Number.isSafeInteger(program[rate]))
      fail(
        409,
        "RATE_UNAVAILABLE",
        "Ehhez a korosztályhoz nincs online ár beállítva."
      );
    if (selection[count])
      lines.push({
        label: `${selection[count]} × ${label}`,
        amountCents: selection[count] * program[rate],
      });
  }
  const transferCount =
    selection.adults +
    selection.children +
    (program.transfer_infants_count === false ? 0 : selection.infants);
  const transfer =
    ["hurghada", "needs_review"].includes(selection.transferZone)
      ? 0
      : transferCount <= 4
        ? 1000
        : transferCount <= 6
          ? 1500
          : 2500;
  if (selection.transferZone !== "needs_review") lines.push({ label: "Szállodai transzfer", amountCents: transfer });
  if (discount>0) lines.push({label:"Kuponkedvezmény",amountCents:-discount});
  const totalCents = lines.reduce((total, line) => total + line.amountCents, 0);
  if (
    !Number.isSafeInteger(totalCents) ||
    totalCents <= 0 ||
    totalCents > 1000000000
  )
    fail(409, "RATE_UNAVAILABLE", "Az online ár nem elérhető.");
  return {
    programId: selection.programId,
    excursionDate: selection.excursionDate,
    departureTime: selection.departureTime,
    totalCents,
    currency: "EUR",
    lineItems: lines,
    transferZone: selection.transferZone,
    transferPending: selection.transferZone === "needs_review",
  };
}
export function moneyCents(money) {
  if (
    !money ||
    money.currency !== "eur" ||
    money.decimals !== 2 ||
    !/^-?\d+(\.\d{1,2})?$/.test(String(money.amount))
  )
    throw new Error("Invalid EUR money");
  const [whole, decimal = ""] = String(money.amount).split(".");
  const sign = whole.startsWith("-") ? -1 : 1;
  const cents =
    sign * (Math.abs(Number(whole)) * 100 + Number(decimal.padEnd(2, "0")));
  if (!Number.isSafeInteger(cents)) throw new Error("Money outside safe range");
  return cents;
}
export function checkoutBody(order, config) {
  return {
    account_id: config.accountId,
    mode: "payment",
    variant: {
      account_id: config.accountId,
      product_id: order.whop_product_id,
      billing_type: "one_time",
      currency: "eur",
      initial_price: order.total_cents / 100,
      renewal_price: 0,
      billing_period: null,
      trial_period_days: null,
      stock: 1,
      unlimited_stock: false,
      force_create_new_plan: true,
      release_method: "buy_now",
      visibility: "hidden",
      title: order.booking_code,
      description: order.program_name,
      override_tax_type: "inclusive",
      payment_method_configuration: {
        enabled: ["card"],
        disabled: [],
        include_platform_defaults: false,
      },
    },
    payment_method_configuration: {
      enabled: ["card"],
      disabled: [],
      include_platform_defaults: false,
    },
    metadata: { booking_id: order.id, booking_code: order.booking_code },
    redirect_url: `${config.origin}/foglalas/allapot?bookingId=${encodeURIComponent(order.id)}`,
  };
}
export function verifyPayment(payment, order, accountId) {
  if (
    payment.account_id !== accountId ||
    payment.checkout_configuration_id !== order.checkout_id ||
    payment.variant_id !== order.variant_id ||
    payment.metadata?.booking_id !== order.id ||
    payment.metadata?.booking_code !== order.booking_code ||
    moneyCents(payment.presentment_total || payment.total) !==
      order.total_cents ||
    payment.payment_method_type !== "card"
  )
    throw new Error("Payment mapping mismatch");
  if (
    payment.presentment_total &&
    moneyCents(payment.presentment_total) !== order.total_cents
  )
    throw new Error("Presentment mismatch");
  if (
    !/^pay_[A-Za-z0-9]+$/.test(payment.id) ||
    !Number.isFinite(Date.parse(payment.updated_at))
  )
    throw new Error("Malformed payment");
  const refundMoney =
    payment.presentment_refunded_amount || payment.refunded_amount;
  const refunded =
    refundMoney && !/^0(?:\.0{1,2})?$/.test(String(refundMoney.amount))
      ? moneyCents(refundMoney)
      : 0;
  if (refunded < 0 || refunded > order.total_cents)
    throw new Error("Refund mismatch");
  const state =
    refunded >= order.total_cents
      ? "refunded"
      : refunded > 0
        ? "partially_refunded"
        : payment.status === "paid"
          ? "paid"
          : ["void", "uncollectible"].includes(payment.status)
            ? "failed"
            : "pending";
  return {
    state,
    refunded,
    providerUpdatedAt: payment.updated_at,
    paidAt: Number.isFinite(Date.parse(payment.paid_at)) ? payment.paid_at : null,
    review: /dispute|resolution/.test(payment.substatus || "") ||
      (state === "paid" && !!order.checkout_expires_at &&
       (!Number.isFinite(Date.parse(payment.paid_at)) || Date.parse(payment.paid_at) >= Date.parse(order.checkout_expires_at))),
  };
}
// Whop v1 uses Standard Webhooks; ws_ secrets are used as their full UTF-8 value.
// See official webhook guide and SDK helper derivation documented in README.
export function verifyWebhook(raw, headers, secret, now = Date.now()) {
  const id = headers["webhook-id"],
    timestamp = headers["webhook-timestamp"],
    signatures = headers["webhook-signature"];
  if (
    !id ||
    !/^\d+$/.test(timestamp || "") ||
    Math.abs(now / 1000 - Number(timestamp)) > 300 ||
    typeof signatures !== "string" ||
    !secret
  )
    fail(401, "INVALID_SIGNATURE", "Invalid webhook signature");
  const expected = createHmac("sha256", secret)
    .update(`${id}.${timestamp}.`)
    .update(raw)
    .digest();
  const valid = signatures.split(" ").some(part => {
    const [version, encoded] = part.split(",");
    if (version !== "v1" || !encoded) return false;
    const actual = Buffer.from(encoded, "base64");
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  });
  if (!valid) fail(401, "INVALID_SIGNATURE", "Invalid webhook signature");
  let event;
  try {
    event = JSON.parse(raw.toString("utf8"));
  } catch {
    fail(400, "INVALID_JSON", "Invalid JSON");
  }
  if (event.id !== id) fail(400, "INVALID_EVENT", "Event ID mismatch");
  return event;
}
