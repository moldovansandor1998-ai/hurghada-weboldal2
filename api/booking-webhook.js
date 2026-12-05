import { waitUntil } from "@vercel/functions";
import { processEvent } from "../server/booking-events.js";
import { API_VERSION, verifyWebhook, fail } from "../server/booking-core.js";
import {
  config as bookingConfig,
  db,
  respond,
  handleError,
} from "../server/booking-runtime.js";
export const config = { api: { bodyParser: false } };
export default async function handler(req, res) {
  try {
    if (req.method !== "POST") fail(405, "METHOD_NOT_ALLOWED", "POST only");
    const c = bookingConfig({ payment: true });
    // Never JSON.stringify req.body here. Signature must cover original bytes.
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      const b = Buffer.from(chunk);
      size += b.length;
      if (size > 1024 * 1024) fail(413, "TOO_LARGE", "Too large");
      chunks.push(b);
    }
    const event = verifyWebhook(
      Buffer.concat(chunks),
      req.headers,
      c.webhookSecret
    );
    if (
      event.account_id !== c.accountId ||
      event.api_version !== "v1" ||
      event.api_version_date !== API_VERSION
    ) {
      console.warn("WHOP_WEBHOOK_SIGNED_ENVELOPE_MISMATCH", {
        accountMatches: event.account_id === c.accountId,
        legacyAccountMatches: event.company_id === c.accountId,
        envelopeMatches: event.api_version === "v1",
        dateMatches: event.api_version_date === API_VERSION,
        datePresent: typeof event.api_version_date === "string",
      });
      fail(400, "WRONG_ACCOUNT_OR_VERSION", "Webhook account/version mismatch");
    }
    const supported =
      /^(payment\.(created|succeeded|failed|pending|canceled|authorized|requires_action)|refund\.(created|updated)|dispute\.(created|updated))$/.test(
        event.type
      );
    if (!supported) return respond(res, 200, { ignored: true });
    const paymentId = event.type.startsWith("payment.")
      ? event.data?.id
      : event.data?.payment_id;
    if (!/^pay_[A-Za-z0-9]+$/.test(paymentId || ""))
      fail(400, "INVALID_EVENT", "Missing payment id");
    // Durable inbox first. A provider retry or maintenance run can recover any
    // crash after this commit, including a process killed during email delivery.
    await db("booking_payment_events", {
      method: "POST",
      prefer: "resolution=ignore-duplicates,return=minimal",
      body: {
        id: event.id,
        event_type: event.type,
        account_id: event.account_id,
        payment_id: paymentId,
      },
    });
    waitUntil(processEvent(event.id));
    return respond(res, 200, { received: true });
  } catch (error) {
    return handleError(res, error);
  }
}
