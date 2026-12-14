import {waitUntil} from "@vercel/functions";
import {parseCheckout, parseSelection, calculateQuote, fail, hash} from "./booking-core.js";
import {db, rpc, respond, enforceOrigin, publicOrder, config} from "./booking-runtime.js";
import {enqueueConfirmation, deliverConfirmation} from "./booking-email.js";
import {weeklySafariWindow} from "./weekly-safari-window.js";

const actions = new Set(["weekly-safari-status","weekly-safari-quote","weekly-safari-claim"]);
export function isWeeklySafariAction(action) {return actions.has(action);}
const messages = {
  SESSION_CONFLICT:"Indíts új foglalási munkamenetet.",
  WEEKLY_CLOSED:"A heti foglalás most zárva van.",
  WEEKLY_UNAVAILABLE:"Ez a heti indulás nem elérhető.",
  TERMS_CHANGED:"A feltételek változtak. Ellenőrizd őket újra.",
  TRANSFER_PAYMENT_UNAVAILABLE:"A transzferdíj online rendezése még nem elérhető.",
  WEEKLY_SOLD_OUT:"A heti hely elkelt.",
};
export async function weeklySafariHandler(req,res,action) {
  // This staging slice intentionally cannot be activated in production.
  if (process.env.VERCEL_ENV === "production" || process.env.WEEKLY_SAFARI_STAGING !== "true" ||
      !process.env.WEEKLY_SAFARI_TEST_DB ||
      process.env.SUPABASE_URL !== process.env.WEEKLY_SAFARI_TEST_DB ||
      process.env.SUPABASE_URL.includes("manmcuikrskjstcaqobj"))
    return respond(res, 200, {enabled:false});
  const serverNow = Date.now();
  const s = weeklySafariWindow(serverNow);
  const p = (await db("booking_programs?slug=eq.super-safari&enabled=eq.true&select=*&limit=1"))?.[0];
  const available = p?.departure_times?.includes("14:00") && p?.operating_weekdays?.includes(5);
  if (!available) return respond(res, 200, {enabled:false});
  const sold = !!(await db(`booking_orders?weekly_safari_date=eq.${s.dateKey}&select=id&limit=1`))?.length;
  if (req.method==="GET" && action==="weekly-safari-status")
    return respond(res,200,{...s,serverNow,enabled:true,phase:sold?"sold_out":s.phase,termsVersion:p.terms_version,cancellationTerms:p.cancellation_terms});
  if (req.method!=="POST") fail(405,"METHOD_NOT_ALLOWED","Nem támogatott művelet.");
  enforceOrigin(req);
  if (action==="weekly-safari-quote" && (s.phase!=="open" || sold)) fail(409,sold?"WEEKLY_SOLD_OUT":"WEEKLY_CLOSED",messages[sold?"WEEKLY_SOLD_OUT":"WEEKLY_CLOSED"]);
  if (req.body?.locallyStaying!==true) fail(400,"NOT_LOCAL","A heti ajánlat a már itt nyaraló vendégeknek szól.");
  const input={...req.body,programId:p.id,excursionDate:s.dateKey,departureTime:"14:00",adults:1,children:0,infants:0,couponCode:null,additionalSelections:[]};
  const selection=parseSelection(input);
  const quote=calculateQuote(p,selection);
  if (quote.transferPending)
    fail(409,"HOTEL_UNKNOWN","Nem ismert a hotel transzferzónája. Írd be a teljes hivatalos nevet.");
  const transferCents=quote.lineItems.find(x=>x.label==="Szállodai transzfer")?.amountCents??0;
  if (action==="weekly-safari-quote")
    return respond(res,200,{totalCents:transferCents,currency:"EUR",transferZone:selection.transferZone,cardAvailable:false});
  if (transferCents) fail(409,"TRANSFER_PAYMENT_UNAVAILABLE",messages.TRANSFER_PAYMENT_UNAVAILABLE);
  if (input.expectedTotalCents!==0) fail(409,"QUOTE_REQUIRED","Kérj friss árajánlatot.");
  // Reuse existing contact/terms validation without changing ordinary paid checkout validation.
  const {statusToken,...request}=parseCheckout({...input,expectedTotalCents:1});
  request.expectedTotalCents=0;
  const c=config();
  if (!c.rateSecret) fail(503,"NOT_CONFIGURED","A foglalás most nem elérhető.");
  const result=await rpc("booking_reserve_weekly_safari",{
    p_request:request,p_request_hash:hash(JSON.stringify(request)),p_token_hash:hash(statusToken),
    p_client_hash:hash(`${c.rateSecret}:${req.headers["x-vercel-forwarded-for"] || req.socket?.remoteAddress || "unknown"}`),
  });
  if (result.error) fail(409,result.error,messages[result.error]??messages.WEEKLY_UNAVAILABLE);
  // Do not send external email from preview test bookings.
  if (process.env.WEEKLY_SAFARI_TEST_EMAIL === "true")
    waitUntil(enqueueConfirmation(result.order).then(()=>deliverConfirmation(result.order.id)));
  return respond(res,200,{...publicOrder(result.order),statusToken});
}
