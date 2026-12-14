import {isWeeklySafariAction,weeklySafariHandler} from "../server/weekly-safari-handler.js";
import {
  parseSelection,
  parseCheckout,
  parseAdditionalSelections,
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
const charterPackages = new Set(["luxor-repulovel", "abu-szimbel-repulovel"]);
const cardBookable = (p) => p?.enabled && p.whop_product_id &&
  (!p.slug.endsWith("-repulovel") || charterPackages.has(p.slug));
export const config = { api: { bodyParser: { sizeLimit: "16kb" } } };
export default async function handler(req, res) {
  try {
    const action = req.query?.action;
    if (isWeeklySafariAction(action)) return await weeklySafariHandler(req,res,action);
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
        programs: programs.filter(cardBookable).map(p => ({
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
      if (!cardBookable(p)) fail(404, "PROGRAM_UNAVAILABLE", "A program nem elérhető.");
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
      const additional=parseAdditionalSelections(req.body);
      const all=[selection,...additional];
      if (new Set(all.map(i=>[i.programId,i.excursionDate,i.departureTime].join('/'))).size!==all.length) fail(400,"INVALID_SELECTION","Ugyanaz az indulás csak egyszer lehet a kosárban.");
      const prices=await Promise.all(all.map(async (i,index)=>{
        const startsAt=await rpc("booking_validate_schedule",{p_program_id:i.programId,p_date:i.excursionDate,p_time:i.departureTime});
        const p=(await db(`booking_programs?id=eq.${i.programId}&enabled=eq.true&limit=1`))?.[0];
        if (!cardBookable(p)) fail(404,"PROGRAM_UNAVAILABLE","A program nem elérhető.");
        if(index && p.terms_version!==i.termsVersion) fail(409,"TERMS_CHANGED","A kosárban lévő program feltételei változtak.");
        return {p, startsAt, i, quote:calculateQuote(p,{...i,transferZone:selection.transferZone})};
      }));
      const first=prices[0];
      const subtotal=prices.flatMap(x=>x.quote.lineItems).filter(x=>x.label!=="Szállodai transzfer").reduce((sum,x)=>sum+x.amountCents,0);
      const offers=prices.length>=4 ? await rpc("booking_basket_offer_v2",{p_items:prices.map(({p,i})=>({slug:p.slug,adults:i.adults,children:i.children,infants:i.infants,adultPriceCents:p.adult_price_cents,childPriceCents:p.child_price_cents??0,infantPriceCents:p.infant_price_cents??0}))}) : {discountCents:0,eligiblePeople:0,airportTransfer:false};
      const discount=selection.couponCode ? await rpc("booking_coupon_discount",{p_code:selection.couponCode,p_subtotal:subtotal-offers.discountCents}) : 0;
      const lineItems=prices.length===1 ? first.quote.lineItems : prices.flatMap(({p,quote,startsAt})=>{
        const fee=quote.lineItems.find(x=>x.label==="Szállodai transzfer")?.amountCents??0;
        const date=new Intl.DateTimeFormat("hu-HU",{timeZone:"Africa/Cairo",month:"short",day:"numeric",...(new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Cairo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(startsAt))==="00:00"?{}:{hour:"2-digit",minute:"2-digit"})}).format(new Date(startsAt));
        return [{label:`${p.name} · ${date}`,amountCents:quote.totalCents-fee},...(fee?[{label:"Szállodai transzfer",amountCents:fee}]:[])];
      });
      if(offers.discountCents)lineItems.push({label:"Ajándék Super Safari",amountCents:-offers.discountCents});
      if(discount)lineItems.push({label:"Kuponkedvezmény",amountCents:-discount});
      return respond(res,200,{
        ...first.quote, startsAt:first.startsAt, termsVersion:first.p.terms_version,cancellationTerms:first.p.cancellation_terms,
        totalCents:prices.reduce((sum,x)=>sum+x.quote.totalCents,0)-offers.discountCents-discount,lineItems,offers,
      });
    }
    if (action === "checkout") {
      const c = bookingConfig({ payment: true, checkout: true });
      const input = parseCheckout(req.body);
      const { statusToken, ...request } = input;
      const order = await rpc("booking_reserve_v2", {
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
