import { previewBasketOffer, safariEligibleSeats } from '@/lib/bookingOfferPreview';
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Check, ChevronDown, CreditCard, Loader2, LockKeyhole, MessageCircle, Plus, ShieldCheck, ShoppingBag, Sparkles } from 'lucide-react'
import { programs, WHATSAPP_NUMBER } from '@/data/programs'
import { useLanguage } from '@/lib/i18n'
import { BookingRequestError, bookingRequest, clearPendingBooking, bookableTimes, calendarDate, dateOnlyDeparture, eur, isOperatingDate, isWhopCheckoutUrl, randomStatusToken, readPendingBooking, requestFingerprint, savePendingBooking } from '@/lib/bookingClient'
import BookingCalendar from '@/components/BookingCalendar'
import type { BookingProgram, BookingQuote, PendingBooking } from '@/lib/bookingClient'

const inputClass = 'mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-normal text-slate-900 outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100 disabled:bg-slate-50 disabled:text-slate-400'

function departureLabel(slug:string,time:string,en:boolean) {
  if (time==='01:00'&&(slug==='kairo-gem'||slug==='kairo-piramisok-szfinx')) return en?'Approx. 01:00–02:00':'Kb. 01:00–02:00'
  return time
}

export default function BookingPage() {
  const { programId } = useParams()
  const { language } = useLanguage()
  const en = language === 'en'
  const [catalog, setCatalog] = useState<BookingProgram[] | null>(null)
  const [error, setError] = useState('')
  const [enabled, setEnabled] = useState(true)
  const selected = catalog?.find((item) => item.slug === programId)
  const staticProgram = programs.find((item) => item.id === programId)
  const isFlight = Boolean(programId && flightWeekdays[programId])
  const flightFallback = programs.filter(p => flightWeekdays[p.id] && !catalog?.some(c => c.slug === p.id))

  useEffect(() => {
    const controller = new AbortController()
    bookingRequest<{ programs: BookingProgram[]; enabled?: boolean }>('catalog', { signal: controller.signal })
      .then((data) => { setCatalog(data.programs); setEnabled(data.enabled !== false) })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'A foglalás nem tölthető be.') })
    return () => controller.abort()
  }, [])

  return <main className="min-h-screen bg-[#f4f7fb] px-4 pb-24 pt-20 sm:px-6 sm:pt-24 lg:pb-16">
    <div className="mx-auto max-w-6xl">
      <Link to={programId ? `/program/${programId}` : '/'} className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-sky-700"><ArrowLeft size={16} />{en ? 'Back to excursions' : 'Vissza a programokhoz'}</Link>
      <header className="relative mb-5 overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#081b31] via-[#123755] to-[#075d75] px-5 py-6 text-white shadow-lg sm:px-8 sm:py-8">
        <div aria-hidden className="pointer-events-none absolute -right-12 -top-24 h-64 w-64 rounded-full border-[32px] border-white/5" />
        <div className="relative mb-2 inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.2em] text-cyan-200"><CalendarDays size={15}/>{en?'Hurghada excursions':'Hurghada programok'}</div>
        <h1 className="relative text-2xl font-black tracking-tight sm:text-4xl">{en?'Book your excursions':'Foglalás és kártyás fizetés'}</h1>
        <p className="relative mt-2 text-sm text-slate-200">{en?'Choose your excursions and pay once, in euros.':'Válassz programokat, és fizess egyszer, euróban.'}</p>
        <span className="relative mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-cyan-100"><LockKeyhole size={13}/>{en?'Secure card payment':'Biztonságos kártyás fizetés'}</span>
      </header>
      {isFlight && staticProgram && !selected && (catalog !== null || error) ? <FlightRequest key={staticProgram.id} slug={staticProgram.id} name={staticProgram.name} en={en}/> : error ? <Notice>{error}</Notice> : catalog === null ? <div className="rounded-3xl border bg-white p-12 text-center" role="status"><Loader2 className="mx-auto mb-3 animate-spin text-sky-600" />{en ? 'Loading departures…' : 'Indulások betöltése…'}</div> : !enabled ? <Notice>{en ? 'Online card booking is not available yet. No payment can be started.' : 'Az online kártyás foglalás még nem elérhető. Fizetés nem indítható.'}</Notice> : selected ? <CardBookingForm key={selected.id} program={selected} catalog={catalog} /> : <div className="rounded-3xl border bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-xl font-bold">{staticProgram ? (en ? 'No online departures available' : 'Nincs elérhető online indulás') : (en ? 'Choose an excursion' : 'Válassz programot')}</h2>
        {staticProgram && <p className="mt-3 text-slate-600">{en ? 'There are currently no bookable card-payment departures for this excursion. Please check back later.' : 'Ehhez a programhoz jelenleg nincs kártyával foglalható indulás. Kérjük, nézz vissza később.'}</p>}
        {!staticProgram && !catalog.length && <p className="mt-3 text-slate-600">{en ? 'No online departures are available at the moment.' : 'Jelenleg nincs online foglalható indulás.'}</p>}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">{catalog.map((item) => <Link key={item.id} to={`/foglalas/${item.slug}`} className="rounded-2xl border border-sky-100 bg-sky-50 p-4 transition hover:border-sky-400"><span className="font-bold text-slate-900">{item.name}</span><span className="mt-2 block text-sm font-semibold text-sky-700">{eur(item.adultPriceCents, language)} / {en ? 'adult' : 'felnőtt'}</span></Link>)}</div>
      </div>}
      {!programId && catalog !== null && flightFallback.length > 0 && <section className="mt-6 rounded-3xl border bg-white p-6"><h2 className="text-xl font-bold">{en?'Flight excursions':'Repülős programok'}</h2><p className="mt-2 text-sm text-slate-600">{en?'Choose a date and send a booking request on WhatsApp. These trips are not paid for by card here.':'Válassz napot, és küldd el a foglalási kérést WhatsAppon. Ezekhez itt nem indítható kártyás fizetés.'}</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{flightFallback.map(p=><Link key={p.id} to={`/foglalas/${p.id}`} className="rounded-xl border p-3 font-bold text-sky-800">{p.name}</Link>)}</div></section>}
      {!isFlight && <a href={`https://wa.me/${WHATSAPP_NUMBER.replace('+', '')}?text=${encodeURIComponent(en ? `Hello! I would like to book ${staticProgram?.name ?? 'an excursion'} and pay in cash.` : `Szia! Készpénzes foglalást szeretnék: ${staticProgram?.name ?? 'hurghadai program'}.`)}`} target="_blank" rel="noopener noreferrer" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 underline underline-offset-4"><MessageCircle size={17} />{en ? 'Book with cash payment on WhatsApp' : 'Készpénzes foglalás WhatsAppon'}</a>}
    </div>
  </main>
}

const flightWeekdays: Record<string, number[]> = {'luxor-repulovel':[1,2,6],'abu-szimbel-repulovel':[3,5]}
function FlightRequest({ slug, name, en }: { slug:string; name:string; en:boolean }) {
  const [date, setDate]=useState<Date|undefined>()
  const [people, setPeople]=useState('1')
  const source=programs.find(p=>p.id===slug)
  const allowed=(d:Date)=>bookableTimes(d,['07:00'],4320).length>0
  const valid=!!date&&isOperatingDate(date,flightWeekdays[slug])&&allowed(date)&&/^[1-9][0-9]{0,2}$/.test(people)
  const link=valid&&date?`https://wa.me/${WHATSAPP_NUMBER.replace('+','')}?text=${encodeURIComponent(en?`Hello, I would like to request ${name} on ${calendarDate(date)} for ${people} guest(s). Please confirm availability and payment options.`:`Szia! Ezt a programot szeretném foglalni: ${name}. Dátum: ${calendarDate(date)}. Létszám: ${people} fő. Kérlek, erősítsétek meg a foglalhatóságot és a fizetést.`)}`:null
  return <section className="rounded-3xl border bg-white p-6"><h2 className="text-xl font-bold">{name}</h2>{source&&<p className="mt-2 text-sm">{eur(source.price*100,en?'en':'hu')} / {en?'adult':'felnőtt'}{source.childPrice&&` · ${source.childPrice}`}</p>}<p className="my-4 text-sm text-slate-700">{en?'Request at least 72 hours before departure. We confirm on WhatsApp. No card payment or automatic confirmation here.':'Az indulás előtt legalább 72 órával kérhető. A foglalást WhatsAppon igazoljuk vissza. Itt nincs kártyaterhelés vagy automatikus visszaigazolás.'}</p><BookingCalendar selected={date} onSelect={setDate} weekdays={flightWeekdays[slug]} canSelect={allowed}/><label className="my-4 block max-w-36 text-sm font-semibold">{en?'Guests':'Létszám'}<input className={inputClass} inputMode="numeric" pattern="[1-9][0-9]{0,2}" value={people} maxLength={3} onChange={e=>setPeople(e.target.value.replace(/[^0-9]/g,''))}/></label>{link?<a className="inline-flex rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white" href={link} target="_blank" rel="noopener noreferrer">{en?'Send booking request on WhatsApp':'Foglalási kérés küldése WhatsAppon'}</a>:<p className="text-sm text-slate-600">{en?'Choose an available date and enter the headcount.':'Válassz foglalható napot és add meg a létszámot.'}</p>}</section>
}

type ExtraTrip={programId:string;excursionDate:string;departureTime:string;adults:number;children:number;infants:number}
const emptyTrip={programId:'',excursionDate:'',departureTime:'',adults:1,children:0,infants:0}
function CardBookingForm({ program:initialProgram,catalog }: { program: BookingProgram;catalog:BookingProgram[] }) {
  const { language } = useLanguage()
  const en = language === 'en'
  const [primaryId,setPrimaryId]=useState(initialProgram.id)
  const program=catalog.find(x=>x.id===primaryId)??initialProgram
  const [date, setDate] = useState<Date | undefined>()
  const [departureTime, setDepartureTime] = useState(program.departureTimes.length === 1 ? program.departureTimes[0] : '')
  const [extras,setExtras]=useState<ExtraTrip[]>([])
  const [newExtra,setNewExtra]=useState<number|null>(null)
  const [safariDeclined,setSafariDeclined]=useState(false)
  const extraEditor=useRef<HTMLDivElement>(null)
  const addProgramLabel=en?'Add excursion':'Program hozzáadása'
  useEffect(()=>{
    if(newExtra!==null) extraEditor.current?.scrollIntoView?.({block:'start'})
  },[newExtra])
  function addProgram(){
    if(!canAdd)return
    setTermsAccepted(false)
    setNewExtra(extras.length)
    setExtras(rows=>[...rows,{...emptyTrip,adults:counts.adults}])
  }
  const [counts, setCounts] = useState({ adults: 1, children: 0, infants: 0 })
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '', hotel: '', room: '', roomPending: false })
  const [couponInput,setCouponInput]=useState('')
  const [couponCode,setCouponCode]=useState('')
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [quote, setQuote] = useState<{ fingerprint: string; data: BookingQuote } | null>(null)
  const [error, setError] = useState('')
  const [quoteError, setQuoteError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const canAdd=!submitting && extras.length<7
  const submitLock = useRef(false)
  const [pending, setPending] = useState<PendingBooking | null>(readPendingBooking)
  const excursionDate = date ? calendarDate(date) : ''
  const occupiedDates = new Set(extras.map(row => row.excursionDate).filter(Boolean))
  const dates = [excursionDate, ...extras.map(row => row.excursionDate)].filter(Boolean)
  const uniqueDates = new Set(dates).size === dates.length
  const eligibleDate = Boolean(date && uniqueDates && isOperatingDate(date, program.operatingWeekdays))
  const lead = program.bookingLeadMinutes ?? (program.slug === 'mahmya-island' || program.slug.endsWith('-repulovel') ? 4320 : 840)
  const availableTimes = date ? bookableTimes(date, program.departureTimes, lead) : program.departureTimes
  const eligibleTime = availableTimes.includes(departureTime)
  function chooseDate(next: Date | undefined) {
    if (next && occupiedDates.has(calendarDate(next))) return
    setTermsAccepted(false)
    setDate(next)
    if (next) { const allowed=bookableTimes(next, program.departureTimes, lead); if (!allowed.includes(departureTime)) setDepartureTime(allowed.length === 1 ? allowed[0] : '') }
  }
  const previewTrips=[{program,date:excursionDate,time:departureTime,...counts},...extras.flatMap(r=>{
    const p=catalog.find(x=>x.id===r.programId)
    return p?[{program:p,date:r.excursionDate,time:r.departureTime,...r}]:[]
  })]
  const asFare=(x:typeof previewTrips[number])=>({...x.program,adults:x.adults,children:x.children,infants:x.infants})
  const earlyOffer=previewBasketOffer(previewTrips.map(asFare))
  const safari=catalog.find(p=>p.slug==='super-safari')
  const safariSelected=previewTrips.some(x=>x.program.slug==='super-safari')
  const scheduledFares=previewTrips.filter(x=>{
    if(!x.date||!x.time) return false
    const d=new Date(x.date+'T12:00:00')
    return isOperatingDate(d,x.program.operatingWeekdays) && bookableTimes(d,x.program.departureTimes,x.program.bookingLeadMinutes??840).includes(x.time)
  }).map(asFare)
  const safariSeats=safariEligibleSeats(scheduledFares)
  const eligibleSafariGuests={
    adults:(safari?.adultPriceCents??0)>0?safariSeats.adults:0,
    children:(safari?.childPriceCents??0)>0?safariSeats.children:0,
    infants:(safari?.infantPriceCents??0)>0?safariSeats.infants:0,
  }
  // Each reservation line requires an adult; do not add a paid chaperone silently.
  const canOfferSafari=!!safari && canAdd && !safariSelected && eligibleSafariGuests.adults>0
  function addFreeSafari(){
    if(!safari||!canOfferSafari)return
    setTermsAccepted(false)
    setNewExtra(extras.length)
    setExtras(rows=>rows.length<7&&!rows.some(x=>x.programId===safari.id)
      ? [...rows,{...emptyTrip,...eligibleSafariGuests,programId:safari.id}]
      : rows)
  }
  const previewTotal=previewTrips.reduce((sum,i)=>sum+i.adults*i.program.adultPriceCents+i.children*(i.program.childPriceCents??0)+i.infants*(i.program.infantPriceCents??0),0)
  const additionalSelections=useMemo(()=>extras.map(item=>({...item,termsVersion:catalog.find(p=>p.id===item.programId)?.termsVersion??''})),[extras,catalog])
  const extrasValid=uniqueDates && additionalSelections.every(row=>{
    const p=catalog.find(item=>item.id===row.programId);
    if(!p||!row.termsVersion||!row.excursionDate||!row.departureTime)return false
    const d=new Date(row.excursionDate+'T12:00:00')
    return isOperatingDate(d,p.operatingWeekdays) && bookableTimes(d,p.departureTimes,p.bookingLeadMinutes??840).includes(row.departureTime)
  })
  const selection = useMemo(() => ({ programId: program.id, excursionDate, departureTime, ...counts, hotelName: customer.hotel.trim(), ...(couponCode ? {couponCode} : {}), additionalSelections }), [program.id, excursionDate, departureTime, counts, customer.hotel, couponCode, additionalSelections])
  const fingerprint = JSON.stringify(selection)
  const currentQuote = quote?.fingerprint === fingerprint ? quote.data : null
  const source = programs.find((item) => item.id === program.slug)
  const validTerms = Boolean(program.termsVersion && program.cancellationTerms)

  useEffect(() => {
    if (!eligibleDate || !eligibleTime || !extrasValid || !selection.hotelName) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      bookingRequest<BookingQuote>('quote', { method: 'POST', signal: controller.signal, body: JSON.stringify(selection) })
        .then((data) => { if (data.termsVersion && data.termsVersion !== program.termsVersion) throw new Error(en ? 'The booking terms changed. Please reload before paying.' : 'A foglalási feltételek változtak. Fizetés előtt frissítsd az oldalt.'); setQuote({ fingerprint, data }); setQuoteError('') })
        .catch((cause: unknown) => { if (!controller.signal.aborted) { setQuote(null); setQuoteError(cause instanceof Error ? cause.message : 'Az ár nem számítható ki.') } })
    }, 200)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [selection, fingerprint, eligibleDate, eligibleTime, extrasValid, program.termsVersion, en])

  async function checkout(event: FormEvent) {
    event.preventDefault()
    if (submitLock.current || !currentQuote || !eligibleDate || !eligibleTime || !extrasValid || !validTerms || !termsAccepted) return
    submitLock.current = true; setSubmitting(true); setError('')
    const body = { ...selection, customer, termsAccepted, termsVersion: program.termsVersion, expectedTotalCents: currentQuote.totalCents }
    try {
      const hash = await requestFingerprint(body)
      let attempt = readPendingBooking()
      if (attempt && attempt.fingerprint !== hash) throw new Error(en ? 'A previous payment attempt is still open. Open its status before starting another booking.' : 'Egy korábbi fizetési próbálkozás még nyitva van. Új foglalás előtt nyisd meg az állapotát.')
      attempt ??= { idempotencyKey: crypto.randomUUID(), statusToken: randomStatusToken(), fingerprint: hash }
      savePendingBooking(attempt); setPending(attempt)
      const result = await bookingRequest<{ bookingId: string; checkoutUrl: string }>('checkout', { method: 'POST', body: JSON.stringify({ ...body, idempotencyKey: attempt.idempotencyKey, statusToken: attempt.statusToken }) })
      const saved = { ...attempt, bookingId: result.bookingId }
      savePendingBooking(saved); setPending(saved)
      if (!isWhopCheckoutUrl(result.checkoutUrl)) throw new Error(en ? 'The payment link could not be verified. Please check your booking status.' : 'A fizetési link nem ellenőrizhető. Kérjük, nyisd meg a foglalás állapotát.')
      window.location.assign(result.checkoutUrl)
    } catch (cause) {
      if (cause instanceof BookingRequestError && (cause.code.startsWith('INVALID_') || ['TERMS_REQUIRED', 'TERMS_CHANGED', 'PRICE_CHANGED', 'COUPON_UNAVAILABLE', 'RATE_UNAVAILABLE', 'DATE_UNAVAILABLE', 'RATE_LIMIT', 'PROGRAM_UNAVAILABLE'].includes(cause.code))) { clearPendingBooking(); setPending(null) }
      setError(cause instanceof Error ? cause.message : 'A fizetés nem indítható.'); setSubmitting(false); submitLock.current = false
    }
  }

  const addButton='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2 text-sm font-extrabold text-white hover:bg-sky-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 disabled:cursor-not-allowed disabled:opacity-45'
  return <form onSubmit={checkout} className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_365px]">
    <nav className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm lg:col-span-2" aria-label={en?'Booking steps':'Foglalás lépései'}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-600 sm:text-sm">
        <a className="text-sky-800 hover:underline" href="#booking-trips">1. {en?'Excursions':'Programok'}</a><span aria-hidden>›</span>
        <a className="hover:underline" href="#booking-contact">2. {en?'Details':'Adatok'}</a><span aria-hidden>›</span>
        <a className="hover:underline" href="#booking-summary">3. {en?'Payment':'Fizetés'}</a>
      </div>
      <button type="button" className={addButton+' w-full sm:w-auto'} disabled={!canAdd} onClick={addProgram}><Plus size={19}/>{addProgramLabel}</button>
    </nav>
    <div className="min-w-0 space-y-5">
      {pending && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p className="font-bold">{en ? 'You have a payment attempt in progress' : 'Van egy folyamatban lévő fizetési próbálkozásod'}</p><p className="mt-1">{en ? 'Check its status before starting a new payment.' : 'Új fizetés előtt ellenőrizd az állapotát, hogy ne foglalj kétszer.'}</p><Link to="/foglalas/allapot" className="mt-2 inline-block font-bold underline">{en ? 'View payment status' : 'Fizetés állapotának megnyitása'}</Link></div>}
      <section id="booking-trips" className="scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-7">
        <Step number="1" title={en ? 'Departure and guests' : 'Indulás és résztvevők'} />
        <div className="mt-5"><ProgramPicker catalog={catalog} selected={program.id} en={en} disabled={submitting} onPick={id=>{
          const next=catalog.find(p=>p.id===id);if(!next||id===program.id)return;
          setPrimaryId(id);setDate(undefined);setDepartureTime(next.departureTimes.length===1?next.departureTimes[0]:'');
          setCounts(previous=>({adults:previous.adults,children:0,infants:0}));setTermsAccepted(false)
        }}/></div>
        <div className="mt-5 grid items-start gap-5 sm:grid-cols-[auto_1fr]">
          <div><p className="mb-2 text-sm font-semibold text-slate-700">{en ? 'Excursion date' : 'Program napja'}</p><BookingCalendar selected={date} onSelect={chooseDate} weekdays={program.operatingWeekdays} canSelect={(d) => !occupiedDates.has(calendarDate(d)) && bookableTimes(d, program.departureTimes, lead).length > 0} disabled={submitting} /></div>
          <div><p className="text-sm leading-6 text-slate-600">{en ? 'Only the operating days of this excursion can be selected.' : 'Csak a program indulási napjai választhatók ki.'}</p>{dateOnlyDeparture(program.departureTimes) ? <p className="mt-3 font-semibold">{en?'Select a day; we confirm the exact time on WhatsApp. Book by 10:00 Egypt time on the preceding day.':'Napot válassz; a pontos indulást WhatsAppon egyeztetjük. Foglalás az előző nap 10:00 előtt, egyiptomi idő szerint.'}</p> : <Field label={en ? 'Departure (Egypt local time)' : 'Indulás (egyiptomi helyi idő)'}><select required value={departureTime} onChange={(event) => setDepartureTime(event.target.value)} className={inputClass} disabled={submitting}><option value="">{en ? 'Choose a time' : 'Válassz időpontot'}</option>{availableTimes.map((time) => <option key={time} value={time}>{departureLabel(program.slug,time,en)}</option>)}</select></Field>}<p className="mt-3 text-xs leading-5 text-slate-500">{en ? 'The programme start shown is approximate. We confirm your exact hotel pick-up time separately.' : 'A megadott programkezdés tájékoztató jellegű. A pontos szállodai felvételi időt külön küldjük.'}</p></div>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3"><Counter label={en ? 'Adults' : 'Felnőttek'} price={program.adultPriceCents} value={counts.adults} min={1} disabled={submitting} setValue={(value) => setCounts({ ...counts, adults: value })} />{program.childPriceCents !== null && <Counter label={program.childLabel || (en ? 'Children' : 'Gyermekek')} price={program.childPriceCents} value={counts.children} min={0} disabled={submitting} setValue={(value) => setCounts({ ...counts, children: value })} />}{program.infantPriceCents !== null && <Counter label={program.infantLabel || (en ? 'Infants' : 'Kisgyermekek')} price={program.infantPriceCents} value={counts.infants} min={0} disabled={submitting} setValue={(value) => setCounts({ ...counts, infants: value })} />}</div>
        {(program.childPriceCents === null || program.infantPriceCents === null) && <p className="mt-3 text-xs leading-5 text-slate-500">{en ? 'Only the passenger categories shown can be booked online. Do not register a child in a different category.' : 'Online csak a megjelenített résztvevőkategóriák foglalhatók. Gyermeket ne jelölj másik kategóriába.'}</p>}
        {source?.guideInfo && <p className="mt-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">{source.guideInfo}</p>}
      </section>
      <section className="rounded-3xl border border-cyan-200 bg-cyan-50/60 p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-extrabold text-slate-900">{en?'More excursions, one payment':'Több program, egy fizetés'}</h2>
          <p className="mt-1 text-sm text-slate-600">{en?'Choose a different day for each excursion. Dates already selected for another excursion are unavailable.' : 'Egy napra csak egy program foglalható. A már kiválasztott napok a többi programnál nem választhatók.'}</p></div>
          <button type="button" className={addButton+' w-full sm:w-auto'} disabled={!canAdd} onClick={addProgram}><Plus size={19}/>{addProgramLabel}</button>
        </div>
        {extras.map((row,index)=>{
          const selected=catalog.find(item=>item.id===row.programId)
          const otherDates=new Set([excursionDate,...extras.filter((_,i)=>i!==index).map(r=>r.excursionDate)].filter(Boolean))
          const update=(values:Partial<ExtraTrip>)=>{setTermsAccepted(false);setExtras(rows=>rows.map((r,i)=>i===index?{...r,...values}:r))}
          const times=row.excursionDate&&selected?bookableTimes(new Date(row.excursionDate+'T12:00:00'),selected.departureTimes,selected.bookingLeadMinutes??840):[]
          return <div data-booking-selection={selected?.slug||""} ref={newExtra===index?extraEditor:undefined} className="mt-4 scroll-mt-24 rounded-2xl border border-sky-200 bg-white p-3 sm:p-4" key={index}>
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-sky-800">{en?'Excursion':'Program'} {index+2}</p>
            <ProgramPicker catalog={catalog} selected={row.programId} en={en} disabled={submitting} forceOpen={newExtra===index&&!selected} onPick={id=>{setNewExtra(null);update({...emptyTrip,adults:row.adults,programId:id})}} />
            {selected&&<><Field label={en?'Date':'Nap'}><BookingCalendar selected={row.excursionDate?new Date(row.excursionDate+'T12:00:00'):undefined} onSelect={d=>{if(d&&otherDates.has(calendarDate(d)))return;update({excursionDate:d?calendarDate(d):'',departureTime:d&&bookableTimes(d,selected.departureTimes,selected.bookingLeadMinutes??840).length===1?bookableTimes(d,selected.departureTimes,selected.bookingLeadMinutes??840)[0]:''})}} weekdays={selected.operatingWeekdays} canSelect={d=>!otherDates.has(calendarDate(d))&&bookableTimes(d,selected.departureTimes,selected.bookingLeadMinutes??840).length>0} disabled={submitting}/></Field>
            {dateOnlyDeparture(selected.departureTimes) ? <p className="mt-2 text-sm">{en?'Exact time arranged on WhatsApp; book by 10:00 Egypt time the day before.':'A pontos időpontot WhatsAppon egyeztetjük. Határidő: előző nap 10:00, egyiptomi idő szerint.'}</p> : <Field label={en?'Time':'Indulás'}><select className={inputClass} required disabled={submitting} value={row.departureTime} onChange={e=>update({departureTime:e.target.value})}><option value="">{en?'Select':'Válassz'}</option>{times.map(t=><option key={t} value={t}>{departureLabel(selected.slug,t,en)}</option>)}</select></Field>}
            <div className="mt-3 grid gap-4 sm:grid-cols-3"><Counter label={en?'Adults':'Felnőttek'} price={selected.adultPriceCents} min={1} value={row.adults} setValue={adults=>update({adults})} disabled={submitting}/>{selected.childPriceCents!==null&&<Counter label={selected.childLabel||'Gyermekek'} price={selected.childPriceCents} min={0} value={row.children} setValue={children=>update({children})} disabled={submitting}/>}
            {selected.infantPriceCents!==null&&<Counter label={selected.infantLabel||'Kisgyermekek'} price={selected.infantPriceCents} min={0} value={row.infants} setValue={infants=>update({infants})} disabled={submitting}/>}</div></>}
            <button type="button" className="mt-3 text-sm font-semibold text-slate-600 underline" disabled={submitting} onClick={()=>{setNewExtra(null);setTermsAccepted(false);setExtras(rows=>rows.filter((_,i)=>i!==index))}}>{en?'Remove excursion':'Program eltávolítása'}</button>
          </div>
        })}
        {!uniqueDates&&<p role="alert" className="mt-3 text-sm font-semibold text-red-800">{en?'Only one excursion per day is allowed. Choose different dates.':'Egy napra csak egy program foglalható. Válassz különböző napokat.'}</p>}
        {extras.length>=7&&<p className="mt-3 text-xs text-slate-600">{en?'A booking can include up to 8 excursions.':'Egy foglalásba legfeljebb 8 program fér.'}</p>}
      </section>
      <div aria-live="polite">
        {canOfferSafari&&!safariDeclined&&<section data-testid="free-safari-offer" aria-labelledby="free-safari-title" className="rounded-3xl border-2 border-emerald-300 bg-emerald-50 p-4 shadow-sm sm:p-6">
          <h2 id="free-safari-title" className="flex items-center gap-2 text-xl font-black text-emerald-900"><Sparkles size={23} aria-hidden/>{en?'FREE SUPER SAFARI':'INGYEN SUPER SAFARI'}</h2>
          <p className="mt-2 text-sm font-semibold text-emerald-950">{en?`Your three paid excursions unlock a free Super Safari for ${eligibleSafariGuests.adults+eligibleSafariGuests.children+eligibleSafariGuests.infants} guests. Pick a date to add it.`:`A három fizetős program mellé ${eligibleSafariGuests.adults+eligibleSafariGuests.children+eligibleSafariGuests.infants} főnek jár ajándékba. Válassz napot, ha szeretnéd hozzáadni.`}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={addFreeSafari} className="rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800">{en?'Choose Super Safari date':'Dátumot választok'}</button>
            <button type="button" onClick={()=>setSafariDeclined(true)} className="rounded-xl border border-emerald-300 bg-white px-4 py-3 text-sm font-semibold text-emerald-900">{en?'No thanks':'Nem szeretném'}</button>
          </div>
        </section>}
        {canOfferSafari&&safariDeclined&&<button type="button" onClick={()=>setSafariDeclined(false)} className="text-sm font-semibold text-emerald-800 underline underline-offset-4">{en?'Show the free Super Safari offer again':'Mégis megnézem az ajándék Super Safarit'}</button>}
      </div>
      <details className="rounded-2xl border border-sky-200 bg-white p-4" aria-label={en?'Booking offers':'Foglalási ajánlatok'}>
        <summary className="flex cursor-pointer list-none items-center gap-2 font-bold text-sky-900 [&::-webkit-details-marker]:hidden"><Sparkles size={17} aria-hidden/>{en?'Offers: free Super Safari and airport transfer':'Ajánlatok: ajándék Super Safari és reptéri transzfer'}<ChevronDown size={17} className="ml-auto" aria-hidden/></summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <article className="rounded-xl bg-white p-3"><h3 className="font-semibold">{en?'Free return airport transfer':'Ingyenes oda-vissza reptéri transzfer'}</h3><p className="mt-1 text-sm text-slate-700">{en?'At least 5 guests and 4 excursions. Flight and hotel details are confirmed on WhatsApp.':'Minimum 5 fő és 4 program. A járatot és az időpontot WhatsAppon egyeztetjük.'}</p></article>
          <article className="rounded-xl bg-white p-3"><h3 className="font-semibold">{en?'Free Super Safari':'Ajándék Super Safari'}</h3><p className="mt-1 text-sm text-slate-700">{en?'Choose three different paid excursions and add Super Safari to the same booking. Super Safari is free for the guests taking all three paid excursions. Not valid with package rates.':'Válassz három különböző fizetős programot, és add hozzá a Super Safarit ugyanahhoz a foglaláshoz. A Super Safari annak jár ajándékba, aki mindhárom fizetős programon részt vesz. Csomagárral nem vonható össze.'}</p></article>
        </div>
        <a className="mt-3 inline-block text-sm font-semibold text-emerald-800 underline" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${WHATSAPP_NUMBER.replace('+','')}?text=${encodeURIComponent(en?'Hi! I would like to ask about the free Super Safari or the free airport transfer.':'Szia! Az ajándék Super Safariról vagy az ingyenes reptéri transzferről szeretnék egyeztetni.')}`}>{en?'Ask about an offer on WhatsApp':'Egyeztetés az ajánlatokról WhatsAppon'}</a>
      </details>
      <section id="booking-contact" className="scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-7"><Step number="2" title={en ? 'Hotel pick-up and contact' : 'Szállodai transzfer és elérhetőség'} /><div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label={en ? 'Hotel name' : 'Szálloda neve'}><input required autoComplete="organization" maxLength={160} value={customer.hotel} onChange={(event) => setCustomer({ ...customer, hotel: event.target.value })} className={inputClass} disabled={submitting} /></Field>
        <div><Field label={en ? 'Room number' : 'Szobaszám'}><input required={!customer.roomPending} maxLength={30} value={customer.room} onChange={(event) => setCustomer({ ...customer, room: event.target.value })} className={inputClass} disabled={submitting || customer.roomPending} /></Field>
        <label className="mt-2 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" disabled={submitting} checked={customer.roomPending} onChange={event=>setCustomer({...customer,roomPending:event.target.checked,room:event.target.checked?'':customer.room})} />{en ? 'I do not have a room number yet; I will send it on WhatsApp.' : 'Még nincs szobaszámom, később megadom WhatsAppon.'}</label></div>
        <Field label={en ? 'Lead guest name' : 'Foglaláshoz tartozó teljes név'}><input required autoComplete="name" minLength={2} maxLength={120} value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} className={inputClass} disabled={submitting} /></Field>
        <Field label={en ? 'Email' : 'E-mail-cím'}><input required type="email" autoComplete="email" maxLength={254} value={customer.email} onChange={(event) => setCustomer({ ...customer, email: event.target.value })} className={inputClass} disabled={submitting} /></Field>
        <Field label={en ? 'WhatsApp number' : 'WhatsApp-szám'}><input required type="tel" autoComplete="tel" placeholder={en ? "+36…" : "06 30… vagy +36…"} minLength={8} maxLength={30} value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} className={inputClass} disabled={submitting} /></Field>
      </div><p className="mt-4 text-sm leading-6 text-slate-500">{en ? 'We send the exact pick-up time by WhatsApp the evening before (20:00–21:00 Egypt time). Your contact details are used for this booking, not a newsletter subscription.' : 'A pontos transzferidőt WhatsAppon küldjük a program előtti este 20:00–21:00 között, egyiptomi idő szerint. Az elérhetőségeidet a foglaláshoz használjuk, hírlevélre nem iratkozol fel.'}</p></section>
      <section className="rounded-3xl border bg-white p-5 shadow-sm sm:p-7"><Step number="3" title={en ? 'Review and pay' : 'Ellenőrzés és fizetés'} />{validTerms ? <><details className="mt-4 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700"><summary className="cursor-pointer font-bold">{en?"Booking and cancellation terms":"Foglalási és lemondási feltételek"}</summary><div className="mt-3 whitespace-pre-line">{program.cancellationTerms}{extras.map((trip,i)=>{const p=catalog.find(item=>item.id===trip.programId);return p?.cancellationTerms&&<p className="mt-3" key={i}><b>{p.name}:</b> {p.cancellationTerms}</p>})}</div></details><label className="mt-4 flex cursor-pointer items-start gap-3 text-sm leading-6 text-slate-700"><input type="checkbox" required checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} disabled={submitting} className="mt-1 h-4 w-4 accent-sky-600" /><span>{en ? 'I have checked the date, passenger categories and total, and accept the booking and cancellation terms.' : 'Ellenőriztem az időpontot, a résztvevőkategóriákat és a végösszeget, és elfogadom a foglalási és lemondási feltételeket.'}</span></label></> : <p className="mt-4 text-sm text-amber-800">{en ? 'The booking terms for this excursion are not available yet. Payment cannot be started.' : 'A program foglalási feltételei még nem érhetők el, ezért fizetés nem indítható.'}</p>}</section>
    </div>
    <aside id="booking-summary" className="scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-4 shadow-md lg:sticky lg:top-24 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-black text-slate-900"><ShoppingBag size={20} className="text-sky-700" aria-hidden/>{en?'Your basket':'A kosarad'}<span className="ml-auto rounded-full bg-sky-100 px-2.5 py-1 text-xs text-sky-800">{1+extras.length}</span></h2>
      <ul aria-label={en?'Selected excursions':'Kiválasztott programok'} className="mt-4 divide-y rounded-xl border border-slate-200">
        {previewTrips.map((trip,index)=>{
          const pic=programs.find(x=>x.id===trip.program.slug)?.image
          const value=trip.adults*trip.program.adultPriceCents+trip.children*(trip.program.childPriceCents??0)+trip.infants*(trip.program.infantPriceCents??0)
          return <li key={index} className="flex items-center gap-3 p-3">
            {pic&&<img src={pic} alt="" loading="lazy" className="h-12 w-16 shrink-0 rounded-lg object-cover"/>}
            <span className="min-w-0 flex-1"><b className="block text-sm text-slate-900">{trip.program.name}</b><span className="text-xs text-slate-600">{trip.adults+trip.children+trip.infants} {en?'guests':'fő'} · {trip.date&&trip.time?`${trip.date} ${trip.time}`:(en?'Date not set':'Időpont még nincs kiválasztva')}</span></span>
            <strong className="whitespace-nowrap text-sm text-sky-800">{eur(value,language)}</strong>
          </li>
        })}
        {extras.some(e=>!e.programId)&&<li className="p-3 text-sm font-semibold text-amber-900">{en?'An added excursion is not selected yet.':'Még van kiválasztásra váró program.'}</li>}
      </ul>
      {!currentQuote&&<div className="mt-3 space-y-2">
        <div className="flex justify-between gap-2 font-bold"><span>{en?'Excursions subtotal':'Programok részösszege'}</span><span>{eur(previewTotal,language)}</span></div>
        {earlyOffer.discountCents>0&&<><div className="flex justify-between gap-2 text-sm font-semibold text-emerald-800"><span>Super Safari · {earlyOffer.eligiblePeople} {en?'guests':'fő'}</span><span>−{eur(earlyOffer.discountCents,language)}</span></div><div className="flex justify-between gap-2 font-bold"><span>{en?'Excursions after the discount':'Programok a kedvezménnyel'}</span><span>{eur(previewTotal-earlyOffer.discountCents,language)}</span></div><p className="text-xs text-slate-600">{en?'Before any hotel transfer fees and coupon.':'A transzferdíj és a kupon nélkül.'}</p></>}
      </div>}
      <div className="my-5 border-t pt-4">{currentQuote ? <>{!!currentQuote.offers?.discountCents && <p className="mb-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">Super Safari: {currentQuote.offers.eligiblePeople} {en?'guests go free':'főnek ajándék'}</p>}{currentQuote.offers?.airportTransfer && <p className="mb-2 rounded-lg bg-sky-50 p-3 text-sm text-sky-900">{en?'Free return airport transfer; flight details arranged on WhatsApp.':'Ingyenes oda-vissza reptéri transzfer. A járatot WhatsAppon egyeztetjük.'}</p>}{currentQuote.transferPending && <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{en ? 'Hotel transfer is not included in this payment. If a surcharge applies, we will confirm it separately by WhatsApp; no automatic charge.' : 'A transzfer még egyeztetendő. Az esetleges felárat WhatsAppon jelezzük; a kártyát utólag nem terheljük automatikusan.'}</p>}<div className="space-y-2 text-sm text-slate-600">{currentQuote.lineItems?.map((item, index) => <div key={index} className="flex justify-between gap-3"><span>{item.label}</span><span className="whitespace-nowrap font-semibold">{eur(item.amountCents, language)}</span></div>)}</div><div className="mt-4 flex items-end justify-between gap-3"><span className="font-bold">{en ? 'Total' : 'Összesen'}</span><strong className="text-3xl font-black text-slate-900">{eur(currentQuote.totalCents, language)}</strong></div><p className="mt-2 text-xs text-slate-500">{en ? 'One-time full payment. No subscription.' : 'Egyszeri teljes fizetés. Nem előfizetés.'}</p></> : <p className="text-sm text-slate-500" role="status">{eligibleDate && eligibleTime && extrasValid && selection.hotelName ? (en ? 'Calculating the confirmed total…' : 'A pontos végösszeg számítása…') : (en ? 'Choose a departure and enter your hotel to see the total.' : 'A transzferrel és kuponnal együtt számolt végösszeghez válassz indulást minden programhoz, és írd be a szállodát.')}</p>}</div>
      <div className="mb-4 rounded-xl bg-slate-50 p-3">
        <Field label={en ? 'Coupon code (optional)' : 'Kuponkód (nem kötelező)'}><input value={couponInput} disabled={submitting} maxLength={48} autoComplete="off" className={inputClass} onChange={e=>setCouponInput(e.target.value)} /></Field>
        <button type="button" className="mt-2 text-sm font-bold text-sky-800" disabled={submitting || !couponInput.trim()} onClick={()=>setCouponCode(couponInput.trim().toUpperCase())}>{en ? 'Apply coupon' : 'Kupon alkalmazása'}</button>
        {couponCode && <button type="button" className="ml-4 text-sm text-slate-600 underline" disabled={submitting} onClick={()=>{setCouponCode('');setCouponInput('')}}>{en ? 'Remove' : 'Eltávolítás'}</button>}
      </div>
      {(error || quoteError) && <div className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error || quoteError}</div>}
      <button type="submit" disabled={submitting || !currentQuote || !eligibleDate || !eligibleTime || !extrasValid || !termsAccepted || !validTerms} className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-base font-bold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none">{submitting ? <Loader2 size={20} className="animate-spin" /> : <CreditCard size={20} />}{en ? 'Pay and book' : 'Fizetés és foglalás'}</button>
      <div className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-600" /><p>{en ? 'Payment takes place on Whop’s secure checkout. Your booking is confirmed only after verified payment. We do not store card details.' : 'A fizetés a Whop biztonságos fizetőoldalán történik. A foglalás az ellenőrzött sikeres fizetés után válik véglegessé. Bankkártyaadatokat nem tárolunk.'}</p></div>
    </aside>
    <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 pt-2 shadow-[0_-6px_25px_rgba(15,23,42,0.08)] lg:hidden" style={{paddingBottom:'max(.55rem, env(safe-area-inset-bottom))'}}>
      <a href="#booking-summary" className="inline-flex min-h-11 min-w-0 flex-col justify-center rounded-lg px-1 text-slate-900"><span className="text-[11px] font-semibold text-slate-600">{currentQuote?(en?'Total':'Végösszeg'):(en?'Basket · subtotal':'Kosár · részösszeg')}</span><strong className="truncate text-sm">{eur(currentQuote?.totalCents??previewTotal-earlyOffer.discountCents,language)}</strong></a>
      <button type="button" className={addButton} disabled={!canAdd} onClick={addProgram}><Plus size={18}/>{addProgramLabel}</button>
    </div>
  </form>
}
function ProgramPicker({catalog,selected,en,disabled,onPick,forceOpen=false}:{catalog:BookingProgram[];selected:string;en:boolean;disabled:boolean;onPick:(id:string)=>void;forceOpen?:boolean}) {
  const [open,setOpen]=useState(forceOpen);const [search,setSearch]=useState('')
  useEffect(()=>{if(forceOpen)setOpen(true)},[forceOpen])
  const name=catalog.find(p=>p.id===selected)?.name
  const items=catalog.filter(p=>p.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
  return <div>
    <button type="button" disabled={disabled} aria-expanded={open} onClick={()=>setOpen(x=>!x)} className="w-full rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-left font-semibold text-sky-900">{name?name+' · '+(en?'Change':'Módosítás'):(en?'Choose an excursion':'Program kiválasztása')} <span className="float-right" aria-hidden>{open?'−':'⌄'}</span></button>
    {open&&<div className="mt-2 rounded-xl border bg-white p-3">
      <input aria-label={en?'Search excursions':'Program keresése'} value={search} onChange={e=>setSearch(e.target.value)} placeholder={en?'Search excursions':'Program keresése…'} className={inputClass} />
      <div className="mt-3 grid max-h-96 gap-2 overflow-auto sm:grid-cols-2">
        {items.map(p=>{
          const image=programs.find(x=>x.id===p.slug)?.image
          return <button key={p.id} type="button" aria-pressed={p.id===selected} data-program-card={p.slug} onClick={()=>{onPick(p.id);setOpen(false);setSearch('')}} className="flex min-h-20 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 text-left hover:border-sky-500">
            {image&&<img src={image} alt="" loading="lazy" className="h-14 w-20 shrink-0 rounded-lg object-cover"/>}
            <span className="min-w-0 text-sm font-semibold text-slate-900"><span className="block">{p.name}</span><span className="block text-sky-700">{eur(p.adultPriceCents,en?'en':'hu')} / {en?'adult':'felnőtt'}</span></span>
          </button>
        })}
      </div>
      {!items.length&&<p className="mt-3 text-sm text-slate-600">{en?'No results':'Nincs ilyen program.'}</p>}
    </div>}
  </div>
}
function Step({ number, title }: { number: string; title: string }) { return <h2 className="flex items-center gap-3 text-lg font-bold text-slate-900"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-800 text-sm font-black text-white">{number}</span>{title}</h2> }
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="mt-4 block text-sm font-semibold text-slate-700">{label}{children}</label> }
function Counter({label,price,min,value,disabled,setValue}:{label:string;price:number;min:number;value:number;disabled:boolean;setValue:(n:number)=>void}) {
  const {language}=useLanguage()
  const [draft,setDraft]=useState<string|null>(null)
  const clamp=(n:number)=>Math.max(min,Math.min(10000,n))
  const apply=(n:number)=>{setDraft(null);setValue(clamp(n))}
  return <label className="block text-sm font-semibold text-slate-700">{label}<span className="mt-1 block text-xs font-normal text-slate-500">{eur(price,language)} / {language==='en'?'person':'fő'}</span>
    <span className="mt-2 flex overflow-hidden rounded-xl border border-slate-200 bg-white">
      <button type="button" disabled={disabled||value<=min} aria-label={language==='en'?'One fewer':'Eggyel kevesebb'} onClick={()=>apply(value-1)} className="min-h-12 w-12 shrink-0 bg-slate-50 text-xl disabled:opacity-35">−</button>
      <input className="min-h-12 w-full min-w-0 border-x border-slate-200 text-center text-base focus:outline-sky-600" type="text" inputMode="numeric" pattern="[0-9]*" maxLength={5} value={draft??String(value)} disabled={disabled}
        onFocus={e=>{e.currentTarget.select();setDraft(String(value))}} onChange={e=>{const d=e.target.value.replace(/[^0-9]/g,'');setDraft(d);if(d)setValue(clamp(Number(d)))}}
        onBlur={()=>{setDraft(null)}} />
      <button type="button" disabled={disabled||value>=10000} aria-label={language==='en'?'One more':'Eggyel több'} onClick={()=>apply(value+1)} className="min-h-12 w-12 shrink-0 bg-slate-50 text-xl disabled:opacity-35">+</button>
    </span></label>
}
function Notice({ children }: { children: ReactNode }) { return <div role="alert" className="rounded-3xl border border-amber-200 bg-white p-7 text-slate-700"><Check className="mb-3 text-amber-600" /><p>{children}</p></div> }
