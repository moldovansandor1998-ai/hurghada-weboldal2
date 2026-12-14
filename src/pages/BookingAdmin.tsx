import { cairoDepartureMs } from '@/lib/bookingClient';
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { AlertTriangle, ArrowLeft, CreditCard, RefreshCw, Save } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { programs as sitePrograms } from "@/data/programs";
import {
  parseEuroCents as asCents,
  bookingWeekdays as weekdays,
  defaultOperatingWeekdays,
  paidPartnerDraft,
  bookingWhatsAppLink,
  chronologicalBookingItems,
} from "@/lib/bookingAdmin";

type Program = {
  id?: string;
  slug: string;
  name: string;
  enabled: boolean;
  adult_price_cents: number;
  child_price_cents: number | null;
  infant_price_cents: number | null;
  child_label: string;
  infant_label: string;
  whop_product_id: string;
  cancellation_terms: string;
  terms_version: string;
  transfer_infants_count: boolean;
  operating_weekdays: number[];
  departure_times: string[];
  booking_lead_minutes: number;
};
type Order = {
  id: string;
  booking_code: string;
  program_id?: string;
  program_name: string;
  starts_at: string;
  adults: number;
  children: number;
  infants: number;
  customer: {
    name?: string;
    email?: string;
    phone?: string;
    hotel?: string;
    room?: string; roomPending?: boolean; bookingOffers?:{offerCode?:string;eligiblePeople?:number;discountCents?:number;airportTransfer?:boolean};
  };
  total_cents: number;
  booking_status: string;
  transfer_zone?: string;
  basket_items?: {programName:string;slug?:string;startsAt:string;adults:number;children:number;infants:number}[];
  provider_paid_at?: string;
  payment_status: string;
  created_at: string;
  checkout_expires_at: string | null;
  supplier_cost_cents: number | null;
  fulfillment_checked_items?: number[];
  fulfillment_completed_at?: string | null;
};
type Exception = {
  id: string;
  order_id: string;
  reason: string;
  created_at: string;
  resolved_at: string | null;
};
type AdminData = {
  programs: Program[];
  orders: Order[];
  archivedOrders: Order[];
  exceptions: Exception[];
};
const inputClass =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100";
const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50";
function pickupAfterDispatch(order: { starts_at: string; provider_paid_at?: string; payment_status: string }) {
  if (order.payment_status !== 'paid' || !order.provider_paid_at) return false;
  const start=new Date(order.starts_at);
  if (!Number.isFinite(start.getTime())) return false;
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(start).map(x=>[x.type,x.value]));
  const prev=new Date(Date.UTC(Number(p.year),Number(p.month)-1,Number(p.day)-1)).toISOString().slice(0,10);
  return Date.parse(order.provider_paid_at)>=cairoDepartureMs(prev,'21:00');
}
const statusLabel = (value: string) =>
  value === "cash_on_site" ? "Helyszíni készpénz / ajándék" :
  ({
    held: "Fizetésre vár",
    confirmed: "Visszaigazolt",
    needs_review: "Ellenőrzést igényel",
    cancelled: "Törölt",
    pending: "Függőben",
    paid: "Fizetve",
    failed: "Sikertelen",
    partially_refunded: "Részben visszatérítve",
    refunded: "Visszatérítve",
  })[value] ?? value;
const euro = (cents: number) =>
  new Intl.NumberFormat("hu-HU", { style: "currency", currency: "EUR" }).format(
    cents / 100
  );
const cairoTime = (value: string, respectDateMarker = false) => {
  if (Number.isNaN(Date.parse(value))) return value;
  const date = new Date(value), timeZone = "Africa/Cairo";
  const dayOnly = respectDateMarker && new Intl.DateTimeFormat("en-GB",{timeZone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(date)==="00:00";
  return new Intl.DateTimeFormat("hu-HU",{timeZone,dateStyle:"medium",...(dayOnly?{}:{timeStyle:"short"})}).format(date) +
    (dayOnly ? " · időpont egyeztetendő" : "");
};
const blankProgram = (slug: string): Program => {
  const source = sitePrograms.find(item => item.id === slug) ?? sitePrograms[0];
  return {
    slug: source.id,
    name: source.name,
    enabled: false,
    adult_price_cents: source.price * 100,
    child_price_cents: null,
    infant_price_cents: null,
    child_label: "",
    infant_label: "",
    whop_product_id: "",
    cancellation_terms: "",
    terms_version: "",
    transfer_infants_count: true,
    operating_weekdays: defaultOperatingWeekdays(source.availability),
    departure_times: [],
    booking_lead_minutes: 0,
  };
};
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      {children}
    </label>
  );
}
async function request<T>(body?: unknown, query = ""): Promise<T> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token)
    throw new Error("Az admin munkamenet lejárt. Jelentkezz be újra.");
  const response = await fetch("/api/booking-admin" + query, {
    method: body ? "POST" : "GET",
    signal: AbortSignal.timeout(30000),
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).catch(() => {
    throw new Error(
      body
        ? "A kapcsolat megszakadt vagy lejárt a várakozási idő. A művelet eredménye bizonytalan; frissíts az ismétlés előtt."
        : "A foglalási szerver nem érhető el. Próbáld meg később a frissítést."
    );
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result)
    throw new Error(
      result?.error || `A foglalási szerver nem elérhető (${response.status}).`
    );
  return result as T;
}

export default function BookingAdmin() {
  const android = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
  const [view,setView]=useState<"bookings"|"settings">("bookings");
  const [listFilter,setListFilter]=useState<"confirmed"|"all"|"completed">("confirmed");
  const [search,setSearch]=useState("");
  const [partnerDraft, setPartnerDraft] = useState<{key:string; value:string} | null>(null);
  const [partnerCopyStatus, setPartnerCopyStatus] = useState("");
  const partnerText = useRef<HTMLTextAreaElement>(null);
  const copyPartnerDraft = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setPartnerCopyStatus("Partnerüzenet másolva.");
    } catch {
      partnerText.current?.focus();
      partnerText.current?.select();
      setPartnerCopyStatus("A szöveg kijelölve. A telefonod másolás gombjával másolhatod.");
    }
  };
  const [data, setData] = useState<AdminData | null>(null);
  const [archiveMore, setArchiveMore] = useState(false);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const initialized = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedSlug, setSelectedSlug] = useState(sitePrograms[0].id);
  const [program, setProgram] = useState<Program>(() =>
    blankProgram(sitePrograms[0].id)
  );
  const [adult, setAdult] = useState(String(sitePrograms[0].price));
  const [child, setChild] = useState("");
  const [infant, setInfant] = useState("");
  const [costs, setCosts] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await request<AdminData>();
      if (
        ![result.programs, result.orders, result.exceptions, result.archivedOrders].every(
          Array.isArray
        )
      )
        throw new Error("Hiányos válasz érkezett a foglalási szervertől.");
      setArchiveMore(result.archivedOrders.length > 100);
      setData({ ...result, archivedOrders: result.archivedOrders.slice(0, 100) });
      if (!initialized.current) {
        const saved = result.programs.find(
          item => item.slug === sitePrograms[0].id
        );
        if (saved) {
          setProgram(saved);
          setAdult(String(saved.adult_price_cents / 100));
          setChild(
            saved.child_price_cents == null
              ? ""
              : String(saved.child_price_cents / 100)
          );
          setInfant(
            saved.infant_price_cents == null
              ? ""
              : String(saved.infant_price_cents / 100)
          );
        }
        initialized.current = true;
      }
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Nem sikerült betölteni az adatokat."
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  const loadMoreArchived = async () => {
    if (!data || archiveLoading || lock.current) return;
    lock.current = true;
    setArchiveLoading(true);
    setError("");
    try {
      const more = await request<Order[]>(undefined, `?action=fulfillment-archive&offset=${data.archivedOrders.length}`);
      setArchiveMore(more.length > 100);
      setData(current => current && ({
        ...current, archivedOrders: [...new Map(
          [...current.archivedOrders, ...more.slice(0, 100)].map(order => [order.id, order])
        ).values()],
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Nem sikerült betölteni a lezárt foglalásokat.");
    } finally {
      setArchiveLoading(false);
      lock.current = false;
    }
  };
  const chooseProgram = (slug: string) => {
    setSelectedSlug(slug);
    const next =
      data?.programs.find(item => item.slug === slug) ?? blankProgram(slug);
    setProgram(next);
    setAdult(String(next.adult_price_cents / 100));
    setChild(
      next.child_price_cents == null ? "" : String(next.child_price_cents / 100)
    );
    setInfant(
      next.infant_price_cents == null
        ? ""
        : String(next.infant_price_cents / 100)
    );
  };
  const perform = async (body: unknown, message: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(body);
      setNotice(message);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "A művelet eredménye nem ellenőrizhető. Frissíts az ismétlés előtt."
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const saveProgram = (event: FormEvent) => {
    event.preventDefault();
    try {
      const next = {
        ...program,
        adult_price_cents: asCents(adult),
        child_price_cents: asCents(child, true),
        infant_price_cents: asCents(infant, true),
      };
      if (next.adult_price_cents == null || next.adult_price_cents <= 0)
        throw new Error("A felnőtt árnak nagyobbnak kell lennie 0 €-nál.");
      if (
        !Number.isInteger(next.booking_lead_minutes) ||
        next.booking_lead_minutes < 0
      )
        throw new Error(
          "A foglalási lezárás egész, nemnegatív percszám legyen."
        );
      if (next.operating_weekdays.length === 0)
        throw new Error("Válassz legalább egy indulási napot.");
      if (next.enabled && next.departure_times.length === 0)
        throw new Error(
          "Az engedélyezéshez legalább egy valós indulási idő szükséges."
        );
      if (
        next.departure_times.some(
          time => !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
        )
      )
        throw new Error("Ellenőrizd az indulási időpontokat.");
      if (new Set(next.departure_times).size !== next.departure_times.length)
        throw new Error("Egy indulási idő csak egyszer szerepelhet.");
      if (next.enabled && !next.whop_product_id?.trim())
        throw new Error("Az engedélyezéshez Whop termékazonosító szükséges.");
      if (
        next.enabled &&
        (!next.cancellation_terms?.trim() || !next.terms_version?.trim())
      )
        throw new Error(
          "Az engedélyezéshez ellenőrzött lemondási feltételek és verzió szükséges."
        );
      if (next.child_price_cents !== null && !next.child_label?.trim())
        throw new Error("Add meg a gyermek korcsoport pontos leírását.");
      if (next.infant_price_cents !== null && !next.infant_label?.trim())
        throw new Error("Add meg a kisgyermek korcsoport pontos leírását.");
      void perform(
        {
          action: "saveProgram",
          program: {
            ...next,
            ...(data?.programs.find(item => item.slug === next.slug)?.id
              ? { id: data.programs.find(item => item.slug === next.slug)?.id }
              : {}),
          },
        },
        "A program beállításait a szerver elmentette."
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Ellenőrizd az árakat."
      );
    }
  };
  const openExceptions =
    data?.exceptions.filter(item => !item.resolved_at) ?? [];
  return (
    <main className="mx-auto max-w-[1200px] space-y-5 px-4 pb-12 pt-24 sm:px-6" aria-label="Online foglalások kezelése">
      <a href="/admin" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-sky-800 hover:bg-sky-50"><ArrowLeft size={16} /> Vissza az adminhoz</a>
      <div className="rounded-3xl bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <CreditCard className="h-6 w-6 text-sky-600" /> Online foglalások
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Itt érkeznek a bankkártyás foglalások. A WhatsAppon egyeztetett foglalások nem kerülnek ide.
            </p>
          </div>
          <button
            type="button"
            className={buttonClass}
            disabled={loading || busy}
            onClick={() => void load()}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />{" "}
            Frissítés
          </button>
        </div>
        <div className="mt-5 flex flex-wrap gap-2"><button type="button" className={view==="bookings"?buttonClass:"rounded-xl border px-4 py-2 text-sm font-semibold"} aria-pressed={view==="bookings"} onClick={()=>setView("bookings")}>Foglalások</button><button type="button" className={view==="settings"?buttonClass:"rounded-xl border px-4 py-2 text-sm font-semibold"} aria-pressed={view==="settings"} onClick={()=>setView("settings")}>Beállítások és fizetési ellenőrzés</button></div>
        {view==="settings"&&<div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" /> Élesítés előtt
            ellenőrizendő
          </p>
          <p className="mt-2">
            Csak jóváhagyott Whop-beállítások és ellenőrzött árak mellett
            engedélyezd az értékesítést. Foglalás csak a program meghirdetett
            indulási napjaira lehetséges, létszámkorlát nélkül.
          </p>
        </div>}
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800"
          >
            {notice}
          </p>
        )}
        {!data && (
          <p className="mt-4 text-sm text-slate-600">
            {loading
              ? "Foglalási adatok betöltése…"
              : "A beállítások csak sikeres adatbetöltés után szerkeszthetők."}
          </p>
        )}
      </div>
      {data && view==="bookings" && <section className="rounded-3xl bg-white p-5 shadow-sm sm:p-7" aria-label="Foglaláslista">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-xl font-bold">Foglaláslista</h3>
          <select aria-label="Foglalás állapota" value={listFilter} onChange={e=>setListFilter(e.target.value==="completed"?"completed":e.target.value==="all"?"all":"confirmed")} className="rounded-xl border px-3 py-2 text-sm"><option value="confirmed">Visszaigazolt foglalások</option><option value="completed">Lezárt foglalások</option><option value="all">Nyitott · minden fizetési állapot</option></select></div>
        <input aria-label="Foglalások keresése" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Keresés: foglalási szám, név, hotel…" className={inputClass+" mt-4"} />
        <div className="mt-4 space-y-3">{(()=>{
          const isArchive = listFilter === "completed";
          const matches = (isArchive ? data.archivedOrders : data.orders).filter(o =>
            (listFilter !== "confirmed" || (o.booking_status==="confirmed" && ["paid","cash_on_site"].includes(o.payment_status))) &&
            [o.booking_code,o.program_name,o.customer?.name,o.customer?.hotel,o.customer?.phone]
              .some(v=>v?.toLowerCase().includes(search.trim().toLowerCase()))
          );
          if (!isArchive) matches.sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at));
          if(!matches.length)return <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Nincs a szűrésnek megfelelő foglalás.</p>
          return matches.map(o=>{
            const name=o.customer?.name||"—";const room=o.customer?.roomPending?"WhatsAppon pótolandó":o.customer?.room||"—";
            const phone=o.customer?.phone??"";
            const whatsappLink = bookingWhatsAppLink(phone, o.booking_code, android);
            const items=o.basket_items?.length?o.basket_items:[{programName:o.program_name,slug:data.programs.find(p=>p.id===o.program_id)?.slug,startsAt:o.starts_at,adults:o.adults,children:o.children,infants:o.infants}];
            const checked = o.fulfillment_checked_items ?? [];
            const canComplete = o.booking_status === "confirmed" && ["paid","cash_on_site"].includes(o.payment_status);
            return <article key={o.id} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex flex-wrap justify-between gap-2"><p><b>{o.booking_code}</b> · {name}</p><span className="rounded-lg bg-sky-50 px-2 py-1 text-sm font-semibold text-sky-900">{statusLabel(o.payment_status)} · {euro(o.total_cents)}</span></div>
              {canComplete && <p className="mt-2 text-xs font-semibold text-slate-500">{checked.length}/{items.length} program lezárva</p>}
              <ul className="mt-3 space-y-1 text-sm text-slate-700">{chronologicalBookingItems(items).map(({item:t,index:i})=>{
                const done = checked.includes(i);
                const details = <>{t.programName} · {cairoTime(t.startsAt, true)} · {t.adults+t.children+t.infants} fő</>;
                const key = o.id+":"+i;
                return <li key={i}>{canComplete ? <label className={`flex min-h-10 cursor-pointer items-start gap-2 rounded-lg px-1 py-2 ${done ? "bg-emerald-50 text-emerald-900" : ""}`}>
                  <input type="checkbox" checked={done} disabled={busy || loading || archiveLoading} className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-700" onChange={event=>{
                    const completed = event.currentTarget.checked;
                    void perform({action:"setItemCompletion",orderId:o.id,index:i,completed},completed
                      ? "Program lezárva. A teljes foglalás az utolsó pipa után átkerül a lezártakhoz."
                      : "A program újra nyitott.");
                  }} />
                  <span>{details}</span>
                </label> : details}
                {canComplete && !isArchive && <div className="mb-2 ml-6">
                  <button type="button" aria-expanded={partnerDraft?.key===key}
                    className="rounded-lg px-2 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                    onClick={()=>{setPartnerCopyStatus("");setPartnerDraft(current=>current?.key===key?null:{key,value:paidPartnerDraft(t,o.customer)});}}>
                    Partnerüzenet
                  </button>
                  {partnerDraft?.key===key && <div className="mt-2 rounded-xl bg-slate-50 p-3">
                    <p className="mb-2 text-xs text-slate-600">Ha kell, másolás előtt hozzáírhatod a vendégneveket és a pontos transzferidőt.</p>
                    <textarea ref={partnerText} aria-label="Szerkeszthető partnerüzenet" rows={10}
                      className={inputClass+" font-mono"} value={partnerDraft.value}
                      onChange={e=>{setPartnerCopyStatus("");setPartnerDraft({key,value:e.target.value});}} />
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button type="button" className={buttonClass} onClick={()=>void copyPartnerDraft(partnerDraft.value)}>Másolás</button>
                      {partnerCopyStatus&&<span role="status" className="text-xs text-slate-700">{partnerCopyStatus}</span>}
                    </div>
                  </div>}
                </div>}</li>;
              })}</ul>
              <p className="mt-3 text-sm text-slate-700">{o.customer?.hotel||"—"} · Szoba: {room}</p>
              {o.customer?.bookingOffers?.airportTransfer&&<p className="mt-2 font-semibold text-sky-800">Ingyenes reptéri transzfer · járat egyeztetendő</p>}{!!o.customer?.bookingOffers?.discountCents&&<p className="mt-2 text-sm text-emerald-800">{o.customer?.bookingOffers?.offerCode==='super-safari-v1'?'Ajándék Super Safari':'Korábbi 3+1 kedvezmény'} · {o.customer?.bookingOffers?.eligiblePeople} fő</p>}
              {!isArchive && o.transfer_zone==="needs_review"&&<p className="mt-2 font-semibold text-amber-800">Transzfer egyeztetendő</p>}
              {!isArchive && pickupAfterDispatch(o)&&<p className="mt-2 font-semibold text-amber-800">Késői foglalás · transzferidő küldendő</p>}
              <p className="mt-3 text-sm text-slate-700"><b>WhatsApp-szám:</b> <span dir="ltr">{phone||"—"}</span></p>
              {whatsappLink && <a className="mt-3 inline-block rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800" href={whatsappLink} target={android?undefined:"_blank"} rel="noopener noreferrer">{android?"WhatsApp Business megnyitása":"WhatsApp megnyitása"}</a>}
            </article>
          })
        })()}</div>
        {listFilter==="completed" && archiveMore && <button type="button" onClick={()=>void loadMoreArchived()} disabled={archiveLoading||busy||loading} className={buttonClass+" mt-4"}>{archiveLoading?"Betöltés…":"További lezárt foglalások"}</button>}
      </section>}
      {data && view==="settings" && (
        <>
          <div className="grid gap-6">
            <form
              onSubmit={saveProgram}
              className="space-y-4 rounded-3xl bg-white p-5 shadow-sm sm:p-6"
            >
              <h3 className="text-lg font-bold text-slate-900">
                Program és EUR árak
              </h3>
              <Field label="Program kiválasztása">
                <select
                  className={inputClass}
                  value={selectedSlug}
                  disabled={busy}
                  onChange={event => chooseProgram(event.target.value)}
                >
                  {sitePrograms.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                      {data.programs.some(saved => saved.slug === item.id)
                        ? " • mentett"
                        : " • még nincs beállítva"}
                    </option>
                  ))}
                </select>
              </Field>
              <button
                type="button"
                className="text-sm font-medium text-sky-700 underline"
                disabled={busy}
                onClick={() => chooseProgram(selectedSlug)}
              >
                Mentett beállítások betöltése / módosítások elvetése
              </button>
              <p className="text-xs text-slate-500">
                A kezdeti felnőtt ár a weboldal tájékoztató ára. Mentés előtt
                ellenőrizd. Üres gyermekár: az adott korcsoport online nem
                foglalható; 0 €: ingyenes.
              </p>
              <div className="space-y-4 rounded-2xl border border-sky-100 bg-sky-50/50 p-4">
                <h4 className="font-semibold text-slate-900">
                  Indulási rend, létszámkorlát nélkül
                </h4>
                <p className="text-sm text-slate-600">
                  A weboldalon:{" "}
                  {
                    sitePrograms.find(item => item.id === selectedSlug)
                      ?.availability
                  }
                  . Időtartam:{" "}
                  {
                    sitePrograms.find(item => item.id === selectedSlug)
                      ?.duration
                  }
                  .
                </p>
                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-slate-700">
                    Foglalható hétköznapok
                  </legend>
                  <div className="flex flex-wrap gap-3">
                    {weekdays.map(day => (
                      <label
                        key={day.value}
                        className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={
                            program.operating_weekdays?.includes(day.value) ??
                            false
                          }
                          onChange={event =>
                            setProgram({
                              ...program,
                              operating_weekdays: event.target.checked
                                ? [
                                    ...(program.operating_weekdays ?? []),
                                    day.value,
                                  ]
                                : program.operating_weekdays.filter(
                                    value => value !== day.value
                                  ),
                            })
                          }
                        />
                        {day.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <p className="text-sm font-medium text-slate-700">
                    Indulási időpontok, egyiptomi helyi idő (Africa/Cairo)
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    A tényleges programkezdést add meg. Reggeli és délutáni
                    turnusnál mindkét időpont szükséges. A rendszer ezek alapján
                    ellenőrzi a 24 órás módosítási határidőt.
                  </p>
                  <div className="mt-2 space-y-2">
                    {program.departure_times?.map((time, index) => (
                      <div className="flex items-center gap-2" key={index}>
                        <Field label={`${index + 1}. indulás`}>
                          <input
                            type="time"
                            className={inputClass}
                            required
                            value={time}
                            onChange={event =>
                              setProgram({
                                ...program,
                                departure_times: program.departure_times.map(
                                  (existing, i) =>
                                    i === index ? event.target.value : existing
                                ),
                              })
                            }
                          />
                        </Field>
                        <button
                          type="button"
                          className="mt-5 text-sm text-red-700 underline"
                          onClick={() =>
                            setProgram({
                              ...program,
                              departure_times: program.departure_times.filter(
                                (_, i) => i !== index
                              ),
                            })
                          }
                        >
                          Eltávolítás
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="mt-3 text-sm font-semibold text-sky-700 underline"
                    onClick={() =>
                      setProgram({
                        ...program,
                        departure_times: [
                          ...(program.departure_times ?? []),
                          "",
                        ],
                      })
                    }
                  >
                    Indulási idő hozzáadása
                  </button>
                </div>
                <Field label="Online foglalás lezárása indulás előtt (perc)">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    className={inputClass}
                    value={program.booking_lead_minutes ?? 0}
                    onChange={event =>
                      setProgram({
                        ...program,
                        booking_lead_minutes: Number(event.target.value),
                      })
                    }
                  />
                </Field>
                <p className="text-xs text-slate-500">
                  A 0 perc azt jelenti, hogy az indulásig lehet foglalni. Nincs
                  férőhelykorlát vagy betelt nap.
                </p>
              </div>
              <Field label="Megjelenített név">
                <input
                  className={inputClass}
                  required
                  value={program.name}
                  onChange={event =>
                    setProgram({ ...program, name: event.target.value })
                  }
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Felnőtt / fő (€)">
                  <input
                    className={inputClass}
                    inputMode="decimal"
                    required
                    value={adult}
                    onChange={event => setAdult(event.target.value)}
                  />
                </Field>
                <Field label="Gyermek / fő (€)">
                  <input
                    className={inputClass}
                    inputMode="decimal"
                    value={child}
                    onChange={event => setChild(event.target.value)}
                  />
                </Field>
                <Field label="Kisgyermek / fő (€)">
                  <input
                    className={inputClass}
                    inputMode="decimal"
                    value={infant}
                    onChange={event => setInfant(event.target.value)}
                  />
                </Field>
              </div>
              <Field label="Gyermek korcsoport (pontos korhatárok)">
                <input
                  className={inputClass}
                  value={program.child_label ?? ""}
                  onChange={event =>
                    setProgram({ ...program, child_label: event.target.value })
                  }
                />
              </Field>
              <Field label="Kisgyermek korcsoport (pontos korhatárok)">
                <input
                  className={inputClass}
                  value={program.infant_label ?? ""}
                  onChange={event =>
                    setProgram({ ...program, infant_label: event.target.value })
                  }
                />
              </Field>
              <Field label="Lemondási és visszatérítési feltételek">
                <textarea
                  className={inputClass}
                  rows={4}
                  value={program.cancellation_terms ?? ""}
                  onChange={event =>
                    setProgram({
                      ...program,
                      cancellation_terms: event.target.value,
                    })
                  }
                />
              </Field>
              <Field label="Feltételek verziója">
                <input
                  className={inputClass}
                  value={program.terms_version ?? ""}
                  onChange={event =>
                    setProgram({
                      ...program,
                      terms_version: event.target.value,
                    })
                  }
                />
              </Field>
              <p className="text-xs text-slate-500">
                Csak jóváhagyott feltételeket adj meg. A verziót a tartalom
                változásakor frissítsd. A vásárló a fizetés előtt fogadja el a
                feltételeket.
              </p>
              <Field label="Whop termékazonosító (prod_…)">
                <input
                  className={inputClass}
                  value={program.whop_product_id ?? ""}
                  onChange={event =>
                    setProgram({
                      ...program,
                      whop_product_id: event.target.value.trim(),
                    })
                  }
                  autoComplete="off"
                />
              </Field>
              <label className="flex items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={program.transfer_infants_count}
                  onChange={event =>
                    setProgram({
                      ...program,
                      transfer_infants_count: event.target.checked,
                    })
                  }
                />
                A kisgyermek is beleszámít a külső körzetek transzferdíjának
                létszámába.
              </label>
              <label className="flex items-start gap-2 text-sm font-semibold text-slate-700">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={program.enabled}
                  onChange={event =>
                    setProgram({ ...program, enabled: event.target.checked })
                  }
                />
                Program online kártyás értékesítése engedélyezve
              </label>
              <button className={buttonClass} disabled={busy || loading}>
                <Save className="h-4 w-4" /> Program mentése
              </button>
            </form>
          </div>
          <div className="rounded-3xl bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-lg font-bold text-slate-900">
              Ellenőrzést igénylő fizetési események ({openExceptions.length})
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              A legutóbbi legfeljebb 200 esemény közül a nyitottak. Késői, hibás
              vagy nem egyeztethető fizetésnél ne igazolj vissza kézzel. A
              fizetés ellenőrzése nem kezdeményez terhelést vagy visszatérítést.
            </p>
            <div className="mt-4 space-y-2">
              {openExceptions.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Nincs nyitott kivétel a betöltött adatokban.
                </p>
              ) : (
                openExceptions.map(item => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm"
                  >
                    <p className="font-semibold">{item.reason}</p>
                    <p className="mt-1 break-all text-amber-900">
                      Rendelés:{" "}
                      {[...data.orders,...data.archivedOrders].find(order => order.id === item.order_id)
                        ?.booking_code ?? item.order_id}{" "}
                      · {cairoTime(item.created_at)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
          <div className="rounded-3xl bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-lg font-bold text-slate-900">
              Kártyás rendelések ({data.orders.length + data.archivedOrders.length})
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              A legutóbbi legfeljebb 200 rendelés. Az állapotok a szervertől
              származnak. A számlázott összeg nem azonos a Whop által kiutalt
              nettó összeggel. A szolgáltatói költség nem tartalmaz
              automatikusan Whop-díjat.
            </p>
            <div className="mt-5 space-y-4">
              {data.orders.length + data.archivedOrders.length === 0 && (
                <p className="text-sm text-slate-500">
                  Még nincs kártyás rendelés a betöltött adatokban.
                </p>
              )}
              {[...data.orders,...data.archivedOrders].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)).slice(0,200).map(order => (
                <article
                  key={order.id}
                  className="rounded-2xl border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap justify-between gap-3">
                    <div>
                      <h4 className="font-bold text-slate-900">
                        {order.booking_code} · {order.program_name}
                      </h4>
                      <p className="mt-1 text-sm text-slate-600">
                        {cairoTime(order.starts_at, true)} (Egyiptom) · {order.adults}{" "}
                        felnőtt, {order.children} gyermek, {order.infants}{" "}
                        kisgyermek
                      </p>
                    </div>
                    <strong className="text-emerald-700">
                      {euro(order.total_cents)}
                    </strong>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    <span className="rounded-lg bg-sky-50 px-3 py-1 text-sky-900">
                      Foglalás: {statusLabel(order.booking_status)}
                      {order.transfer_zone === "needs_review" && <span className="ml-2 rounded bg-amber-100 px-2 py-1 text-amber-900">Transzfer egyeztetendő</span>}
                    </span>
                    <span className="rounded-lg bg-slate-100 px-3 py-1 text-slate-800">
                      Fizetés: {statusLabel(order.payment_status)}
                    </span>
                    {pickupAfterDispatch(order) && <span className="rounded bg-amber-100 px-2 py-1 text-amber-900">Késői foglalás · transzferidő küldendő</span>}
                  </div>
                  {(order.basket_items?.length??0)>1 && <ul className="mt-3 space-y-1 text-sm">{chronologicalBookingItems(order.basket_items ?? []).map(({item:trip,index})=><li key={index}>{trip.programName} · {cairoTime(trip.startsAt, true)} · {trip.adults+trip.children+trip.infants} fő</li>)}</ul>}
                  <p className="mt-3 break-words text-sm text-slate-700">
                    {order.customer?.name} · {order.customer?.email} ·{" "}
                    {order.customer?.phone}
                    <br />
                    Hotel: {order.customer?.hotel || "—"} · Szoba:{" "}
                    {order.customer?.roomPending ? "WhatsAppon pótolandó" : order.customer?.room || "—"}
                  </p>
                  {order.checkout_expires_at && (
                    <p className="mt-2 text-xs text-slate-500">
                      Fizetési határidő: {cairoTime(order.checkout_expires_at)}{" "}
                      (Egyiptom). Lejárt idő önmagában nem bizonyít sikertelen
                      fizetést.
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap items-end gap-3">
                    <button
                      type="button"
                      className={buttonClass}
                      disabled={busy || loading}
                      onClick={() =>
                        void perform(
                          { action: "reconcile", orderId: order.id },
                          "A szerver elvégezte a fizetési állapot ellenőrzését."
                        )
                      }
                    >
                      <RefreshCw className="h-4 w-4" /> Fizetés ellenőrzése
                    </button>
                    <form
                      className="flex flex-wrap items-end gap-2"
                      onSubmit={event => {
                        event.preventDefault();
                        try {
                          const supplierCostCents = asCents(
                            costs[order.id] ??
                              (order.supplier_cost_cents == null
                                ? ""
                                : String(order.supplier_cost_cents / 100))
                          );
                          void perform(
                            {
                              action: "setSupplierCost",
                              orderId: order.id,
                              supplierCostCents,
                            },
                            "A szolgáltatói költséget a szerver elmentette."
                          );
                        } catch (cause) {
                          setError(
                            cause instanceof Error
                              ? cause.message
                              : "Hibás költség."
                          );
                        }
                      }}
                    >
                      <Field label="Tényleges szolgáltatói költség (€)">
                        <input
                          className={inputClass}
                          inputMode="decimal"
                          required
                          value={
                            costs[order.id] ??
                            (order.supplier_cost_cents == null
                              ? ""
                              : String(order.supplier_cost_cents / 100))
                          }
                          onChange={event =>
                            setCosts({
                              ...costs,
                              [order.id]: event.target.value,
                            })
                          }
                        />
                      </Field>
                      <button
                        className={buttonClass}
                        disabled={busy || loading}
                      >
                        Költség mentése
                      </button>
                    </form>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
