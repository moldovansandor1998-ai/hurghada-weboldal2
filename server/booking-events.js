import { db, applyPayment, oneOrder } from "./booking-runtime.js";
import { enqueueConfirmation, deliverConfirmation } from "./booking-email.js";
// Durable event already persisted before this runs. Safe for concurrent duplicate
// deliveries; the payment RPC serializes each order and stores provider timestamps.
export async function processEvent(eventId) {
  try {
    const event = (
      await db(
        `booking_payment_events?id=eq.${encodeURIComponent(eventId)}&limit=1`
      )
    )[0];
    if (!event) return;
    await db(`booking_payment_events?id=eq.${encodeURIComponent(eventId)}`, {
      method: "PATCH",
      body: { last_attempt_at: new Date().toISOString() },
    });
    const outcome = event.processed_at
      ? event.order_id
        ? await oneOrder(event.order_id)
        : null
      : await applyPayment(event.payment_id, event.id);
    if (outcome?.ignored)
      await db(`booking_payment_events?id=eq.${encodeURIComponent(eventId)}`, {
        method: "PATCH",
        body: { processed_at: new Date().toISOString() },
      });
    if (outcome?.id) {
      await enqueueConfirmation(outcome);
      await deliverConfirmation(outcome.id);
    }
  } catch {
    await db(`booking_payment_events?id=eq.${encodeURIComponent(eventId)}`, {
      method: "PATCH",
      body: { error_code: "RETRY_REQUIRED" },
    }).catch(() => {});
  }
}
