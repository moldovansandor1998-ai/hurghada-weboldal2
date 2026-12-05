import { previewBasketOffer } from '@/lib/bookingOfferPreview';
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, CreditCard, Loader2, LockKeyhole, MessageCircle, ShieldCheck } from 'lucide-react'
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

  return <main className="min-h-screen bg-gradient-to-b from-sky-50 to-slate-50 px-4 pb-16 pt-24 sm:px-6">
    <div className="mx-auto max-w-6xl">
      <Link to={programId ? `/program/${programId}` : '/'} className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-sky-700"><ArrowLeft size={16} />{en ? 'Back to excursions' : 'Vissza a programokhoz'}</Link>
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div><p className="mb-2 text-sm font-bold uppercase tracking-wider text-sky-700">{en ? 'Your next adventure' : 'A következő élményed'}</p><h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">{en ? 'Book and pay by card' : 'Foglalás és kártyás fizetés'}</h1><p className="mt-3 max-w-xl text-slate-600">{en ? 'Choose your excursion and departure, then pay securely online. Cash bookings are handled only on WhatsApp.' : 'Válassz programot és indulást, majd fizess biztonságosan online. Készpénzes foglalást kizárólag WhatsAppon intézünk.'}</p></div>
        <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white px-4 py-2 text-sm font-semibold text-sky-800"><LockKeyhole size={16} />{en ? 'One-time payment in EUR' : 'Egyszeri fizetés euróban'}</span>
      </div>
      {enabled && catalog !== null && catalog.length > 0 && <p className="mb-5 rounded-xl bg-white px-4 py-3 text-sm text-slate-600">{en ? 'Only the excursions listed below are currently available for card booking. For other excursions or an age group not shown in the form, contact us on WhatsApp before paying.' : 'Kártyával jelenleg az itt felsorolt programokat foglalhatod. Más program vagy az űrlapon nem szereplő korosztály esetén fizetés előtt egyeztess velünk WhatsAppon.'}</p>}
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
  const [counts, setCounts] = useState({ adults: 1, children: 0, infants: 0 })
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '', hotel: '', room: '', roomPending: false })
  const [couponInput,setCouponInput]=useState('')
  const [couponCode,setCouponCode]=useState('')
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [quote, setQuote] = useState<{ fingerprint: string; data: BookingQuote } | null>(null)
  const [error, setError] = useState('')
  const [quoteError, setQuoteError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const submitLock = useRef(false)
  const [pending, setPending] = useState<PendingBooking | null>(readPendingBooking)
  const excursionDate = date ? calendarDate(date) : ''
  const eligibleDate = Boolean(date && isOperatingDate(date, program.operatingWeekdays))
  const lead = program.bookingLeadMinutes ?? (program.slug === 'mahmya-island' || program.slug.endsWith('-repulovel') ? 4320 : 840)
  const availableTimes = date ? bookableTimes(date, program.departureTimes, lead) : program.departureTimes
  const eligibleTime = availableTimes.includes(departureTime)
  function chooseDate(next: Date | undefined) {
    setDate(next)
    if (next) { const allowed=bookableTimes(next, program.departureTimes, lead); if (!allowed.includes(departureTime)) setDepartureTime(allowed.length === 1 ? allowed[0] : '') }
  }
  const previewTrips=[{program,date:excursionDate,time:departureTime,...counts},...extras.flatMap(r=>{
    const p=catalog.find(x=>x.id===r.programId)
    return p?[{program:p,date:r.excursionDate,time:r.departureTime,...r}]:[]
  })]
  const earlyOffer=previewBasketOffer(previewTrips.map(x=>({...x.program,adults:x.adults,children:x.children,infants:x.infants})))
  const previewTotal=previewTrips.reduce((sum,i)=>sum+i.adults*i.program.adultPriceCents+i.children*(i.program.childPriceCents??0)+i.infants*(i.program.infantPriceCents??0),0)
  const additionalSelections=useMemo(()=>extras.map(item=>({...item,termsVersion:catalog.find(p=>p.id===item.programId)?.termsVersion??''})),[extras,catalog])
  const extrasValid=additionalSelections.every(row=>{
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

  return <form onSubmit={checkout} className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
    <div className="space-y-5">
      {pending && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p className="font-bold">{en ? 'You have a payment attempt in progress' : 'Van egy folyamatban lévő fizetési próbálkozásod'}</p><p className="mt-1">{en ? 'Check its status before starting a new payment.' : 'Új fizetés előtt ellenőrizd az állapotát, hogy ne foglalj kétszer.'}</p><Link to="/foglalas/allapot" className="mt-2 inline-block font-bold underline">{en ? 'View payment status' : 'Fizetés állapotának megnyitása'}</Link></div>}
      <section className="rounded-3xl border bg-white p-5 shadow-sm sm:p-7">
        <Step number="1" title={en ? 'Departure and guests' : 'Indulás és résztvevők'} />
        <div className="mt-5"><ProgramPicker catalog={catalog} selected={program.id} en={en} disabled={submitting} onPick={id=>{
          const next=catalog.find(p=>p.id===id);if(!next||id===program.id)return;
          setPrimaryId(id);setDate(undefined);setDepartureTime(next.departureTimes.length===1?next.departureTimes[0]:'');
          setCounts(previous=>({adults:previous.adults,children:0,infants:0}));setTermsAccepted(false)
        }}/></div>
        <div className="mt-5 grid items-start gap-5 sm:grid-cols-[auto_1fr]">
          <div><p className="mb-2 text-sm font-semibold text-slate-700">{en ? 'Excursion date' : 'Program napja'}</p><BookingCalendar selected={date} onSelect={chooseDate} weekdays={program.operatingWeekdays} canSelect={(d) => bookableTimes(d, program.departureTimes, lead).length > 0} disabled={submitting} /></div>
          <div><p className="text-sm leading-6 text-slate-600">{en ? 'Only the operating days of this excursion can be selected.' : 'Csak a program indulási napjai választhatók ki.'}</p>{dateOnlyDeparture(program.departureTimes) ? <p className="mt-3 font-semibold">{en?'Select a day; we confirm the exact time on WhatsApp. Book by 10:00 Egypt time on the preceding day.':'Napot válassz; a pontos indulást WhatsAppon egyeztetjük. Foglalás az előző nap 10:00 előtt, egyiptomi idő szerint.'}</p> : <Field label={en ? 'Departure (Egypt local time)' : 'Indulás (egyiptomi helyi idő)'}><select required value={departureTime} onChange={(event) => setDepartureTime(event.target.value)} className={inputClass} disabled={submitting}><option value="">{en ? 'Choose a time' : 'Válassz időpontot'}</option>{availableTimes.map((time) => <option key={time} value={time}>{departureLabel(program.slug,time,en)}</option>)}</select></Field>}<p className="mt-3 text-xs leading-5 text-slate-500">{en ? 'The programme start shown is approximate. We confirm your exact hotel pick-up time separately.' : 'A megadott programkezdés tájékoztató jellegű. A pontos szállodai felvételi időt külön küldjük.'}</p></div>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3"><Counter label={en ? 'Adults' : 'Felnőttek'} price={program.adultPriceCents} value={counts.adults} min={1} disabled={submitting} setValue={(value) => setCounts({ ...counts, adults: value })} />{program.childPriceCents !== null && <Counter label={program.childLabel || (en ? 'Children' : 'Gyermekek')} price={program.childPriceCents} value={counts.children} min={0} disabled={submitting} setValue={(value) => setCounts({ ...counts, children: value })} />}{program.infantPriceCents !== null && <Counter label={program.infantLabel || (en ? 'Infants' : 'Kisgyermekek')} price={program.infantPriceCents} value={counts.infants} min={0} disabled={submitting} setValue={(value) => setCounts({ ...counts, infants: value })} />}</div>
        {(program.childPriceCents === null || program.infantPriceCents === null) && <p className="mt-3 text-xs leading-5 text-slate-500">{en ? 'Only the passenger categories shown can be booked online. Do not register a child in a different category.' : 'Online csak a megjelenített résztvevőkategóriák foglalhatók. Gyermeket ne jelölj másik kategóriába.'}</p>}
        {source?.guideInfo && <p className="mt-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">{source.guideInfo}</p>}
      </section>
      <section className="rounded-3xl border bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-bold">{en ? 'Add more excursions' : 'Még egy program ugyanahhoz a foglaláshoz'}</h2>
        <p className="mt-2 text-sm text-slate-600">{en ? 'Pick a date and headcount for each excursion. Pay once at the end.' : 'Minden programhoz külön választhatsz dátumot és létszámot. A végén csak egyszer fizetsz.'}</p>
        {extras.map((row,index)=>{
          const selected=catalog.find(item=>item.id===row.programId)
          const update=(values:Partial<ExtraTrip>)=>{setTermsAccepted(false);setExtras(rows=>rows.map((r,i)=>i===index?{...r,...values}:r))}
          const times=row.excursionDate&&selected?bookableTimes(new Date(row.excursionDate+'T12:00:00'),selected.departureTimes,selected.bookingLeadMinutes??840):[]
          return <div className="mt-3 rounded-xl border p-3" key={index}>
            <ProgramPicker catalog={catalog} selected={row.programId} en={en} disabled={submitting} onPick={id=>update({...emptyTrip,adults:row.adults,programId:id})} />
            {selected&&<><Field label={en?'Date':'Nap'}><BookingCalendar selected={row.excursionDate?new Date(row.excursionDate+'T12:00:00'):undefined} onSelect={d=>update({excursionDate:d?calendarDate(d):'',departureTime:d&&bookableTimes(d,selected.departureTimes,selected.bookingLeadMinutes??840).length===1?bookableTimes(d,selected.departureTimes,selected.bookingLeadMinutes??840)[0]:''})} weekdays={selected.operatingWeekdays} canSelect={d=>bookableTimes(d,selected.departureTimes,selected.bookingLeadMinutes??840).length>0} disabled={submitting}/></Field>
            {dateOnlyDeparture(selected.departureTimes) ? <p className="mt-2 text-sm">{en?'Exact time arranged on WhatsApp; book by 10:00 Egypt time the day before.':'A pontos időpontot WhatsAppon egyeztetjük. Határidő: előző nap 10:00, egyiptomi idő szerint.'}</p> : <Field label={en?'Time':'Indulás'}><select className={inputClass} required disabled={submitting} value={row.departureTime} onChange={e=>update({departureTime:e.target.value})}><option value="">{en?'Select':'Válassz'}</option>{times.map(t=><option key={t} value={t}>{departureLabel(selected.slug,t,en)}</option>)}</select></Field>}
            <div className="mt-3 grid gap-4 sm:grid-cols-3"><Counter label={en?'Adults':'Felnőttek'} price={selected.adultPriceCents} min={1} value={row.adults} setValue={adults=>update({adults})} disabled={submitting}/>{selected.childPriceCents!==null&&<Counter label={selected.childLabel||'Gyermekek'} price={selected.childPriceCents} min={0} value={row.children} setValue={children=>update({children})} disabled={submitting}/>}
            {selected.infantPriceCents!==null&&<Counter label={selected.infantLabel||'Kisgyermekek'} price={selected.infantPriceCents} min={0} value={row.infants} setValue={infants=>update({infants})} disabled={submitting}/>}</div></>}
            <button type="button" className="mt-3 text-sm font-semibold text-slate-600 underline" disabled={submitting} onClick={()=>{setTermsAccepted(false);setExtras(rows=>rows.filter((_,i)=>i!==index))}}>{en?'Remove excursion':'Program eltávolítása'}</button>
          </div>
        })}
        <button type="button" className="mt-3 rounded-lg bg-sky-50 px-4 py-2 font-bold text-sky-800" disabled={submitting||extras.length>=7} onClick={()=>{setTermsAccepted(false);setExtras(rows=>[...rows,{...emptyTrip,adults:counts.adults}])}}>{en?'+ Add another excursion':'+ Még egy program hozzáadása'}</button>
      </section>
      <section className="rounded-3xl border border-sky-200 bg-sky-50 p-5" aria-label={en?'Booking offers':'Foglalási ajánlatok'}>
        <h2 className="text-lg font-bold">{en?'Booking offers':'Foglalási ajánlatok'}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <article className="rounded-xl bg-white p-3"><h3 className="font-semibold">{en?'Free return airport transfer':'Ingyenes oda-vissza reptéri transzfer'}</h3><p className="mt-1 text-sm text-slate-700">{en?'At least 5 guests and 4 excursions. Flight and hotel details are confirmed on WhatsApp.':'Minimum 5 fő és 4 program. A járatot és az időpontot WhatsAppon egyeztetjük.'}</p></article>
          <article className="rounded-xl bg-white p-3"><h3 className="font-semibold">{en?'3+1 excursion offer':'3+1 akció'}</h3><p className="mt-1 text-sm text-slate-700">{en?'Book four excursions and the cheapest excursion is free. Not valid with package rates. The checkout calculates the discount from the booked headcounts.':'Négy programból a legolcsóbb ingyenes. Csomagárral nem vonható össze. A kosár a megadott létszámok alapján automatikusan levonja a kedvezményt.'}</p></article>
        </div>
        <a className="mt-3 inline-block text-sm font-semibold text-emerald-800 underline" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${WHATSAPP_NUMBER.replace('+','')}?text=${encodeURIComponent(en?'Hi! I would like to ask about the 3+1 excursion offer or the free airport transfer.':'Szia! A 3+1 akcióról vagy az ingyenes reptéri transzferről szeretnék egyeztetni.')}`}>{en?'Ask about an offer on WhatsApp':'Egyeztetés az ajánlatokról WhatsAppon'}</a>
      </section>
      <section className="rounded-3xl border bg-white p-5 shadow-sm sm:p-7"><Step number="2" title={en ? 'Hotel pick-up and contact' : 'Szállodai transzfer és elérhetőség'} /><div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label={en ? 'Hotel name' : 'Szálloda neve'}><input required autoComplete="organization" maxLength={160} value={customer.hotel} onChange={(event) => setCustomer({ ...customer, hotel: event.target.value })} className={inputClass} disabled={submitting} /></Field>
        <div><Field label={en ? 'Room number' : 'Szobaszám'}><input required={!customer.roomPending} maxLength={30} value={customer.room} onChange={(event) => setCustomer({ ...customer, room: event.target.value })} className={inputClass} disabled={submitting || customer.roomPending} /></Field>
        <label className="mt-2 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" disabled={submitting} checked={customer.roomPending} onChange={event=>setCustomer({...customer,roomPending:event.target.checked,room:event.target.checked?'':customer.room})} />{en ? 'I do not have a room number yet; I will send it on WhatsApp.' : 'Még nincs szobaszámom, később megadom WhatsAppon.'}</label></div>
        <Field label={en ? 'Lead guest name' : 'Foglaláshoz tartozó teljes név'}><input required autoComplete="name" minLength={2} maxLength={120} value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} className={inputClass} disabled={submitting} /></Field>
        <Field label={en ? 'Email' : 'E-mail-cím'}><input required type="email" autoComplete="email" maxLength={254} value={customer.email} onChange={(event) => setCustomer({ ...customer, email: event.target.value })} className={inputClass} disabled={submitting} /></Field>
        <Field label={en ? 'WhatsApp number' : 'WhatsApp-szám'}><input required type="tel" autoComplete="tel" placeholder={en ? "+36…" : "06 30… vagy +36…"} minLength={8} maxLength={30} value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} className={inputClass} disabled={submitting} /></Field>
      </div><p className="mt-4 text-sm leading-6 text-slate-500">{en ? 'We send the exact pick-up time by WhatsApp the evening before (20:00–21:00 Egypt time). Your contact details are used for this booking, not a newsletter subscription.' : 'A pontos transzferidőt WhatsAppon küldjük a program előtti este 20:00–21:00 között, egyiptomi idő szerint. Az elérhetőségeidet a foglaláshoz használjuk, hírlevélre nem iratkozol fel.'}</p></section>
      <section className="rounded-3xl border bg-white p-5 shadow-sm sm:p-7"><Step number="3" title={en ? 'Review and pay' : 'Ellenőrzés és fizetés'} />{validTerms ? <><div className="mt-4 whitespace-pre-line rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">{program.cancellationTerms}{extras.map((trip,i)=>{const p=catalog.find(item=>item.id===trip.programId);return p?.cancellationTerms&&<p className="mt-3" key={i}><b>{p.name}:</b> {p.cancellationTerms}</p>})}</div><label className="mt-4 flex cursor-pointer items-start gap-3 text-sm leading-6 text-slate-700"><input type="checkbox" required checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} disabled={submitting} className="mt-1 h-4 w-4 accent-sky-600" /><span>{en ? 'I have checked the date, passenger categories and total, and accept the booking and cancellation terms shown above.' : 'Ellenőriztem az időpontot, a résztvevőkategóriákat és a végösszeget, és elfogadom a fenti foglalási és lemondási feltételeket.'}</span></label></> : <p className="mt-4 text-sm text-amber-800">{en ? 'The booking terms for this excursion are not available yet. Payment cannot be started.' : 'A program foglalási feltételei még nem érhetők el, ezért fizetés nem indítható.'}</p>}</section>
    </div>
    <aside className="rounded-3xl border bg-white p-5 shadow-sm lg:sticky lg:top-24 sm:p-6">
      {source && <img src={source.image} alt="" className="mb-5 aspect-[16/9] w-full rounded-2xl object-cover" />}
      <h2 className="text-lg font-black text-slate-900">{en ? 'Booking summary' : 'Foglalásod összesítése'}</h2>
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
      </ul>
      {!currentQuote&&<div className="mt-3 space-y-2">
        <div className="flex justify-between gap-2 font-bold"><span>{en?'Excursions subtotal':'Programok részösszege'}</span><span>{eur(previewTotal,language)}</span></div>
        {earlyOffer.discountCents>0&&<><div className="flex justify-between gap-2 text-sm font-semibold text-emerald-800"><span>3+1 · {earlyOffer.eligiblePeople} {en?'guests':'fő'}</span><span>−{eur(earlyOffer.discountCents,language)}</span></div><div className="flex justify-between gap-2 font-bold"><span>{en?'Excursions after 3+1':'Programok a 3+1 kedvezménnyel'}</span><span>{eur(previewTotal-earlyOffer.discountCents,language)}</span></div><p className="text-xs text-slate-600">{en?'Before any hotel transfer fees and coupon.':'A transzferdíj és a kupon nélkül.'}</p></>}
      </div>}
      <div className="my-5 border-t pt-4">{currentQuote ? <>{!!currentQuote.offers?.discountCents && <p className="mb-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">3+1: {currentQuote.offers.eligiblePeople} {en?'eligible guests':'főre jár az ingyenes program'}</p>}{currentQuote.offers?.airportTransfer && <p className="mb-2 rounded-lg bg-sky-50 p-3 text-sm text-sky-900">{en?'Free return airport transfer; flight details arranged on WhatsApp.':'Ingyenes oda-vissza reptéri transzfer. A járatot WhatsAppon egyeztetjük.'}</p>}{currentQuote.transferPending && <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{en ? 'Hotel transfer is not included in this payment. If a surcharge applies, we will confirm it separately by WhatsApp; no automatic charge.' : 'A transzfer még egyeztetendő. Az esetleges felárat WhatsAppon jelezzük; a kártyát utólag nem terheljük automatikusan.'}</p>}<div className="space-y-2 text-sm text-slate-600">{currentQuote.lineItems?.map((item, index) => <div key={index} className="flex justify-between gap-3"><span>{item.label}</span><span className="whitespace-nowrap font-semibold">{eur(item.amountCents, language)}</span></div>)}</div><div className="mt-4 flex items-end justify-between gap-3"><span className="font-bold">{en ? 'Total' : 'Összesen'}</span><strong className="text-3xl font-black text-slate-900">{eur(currentQuote.totalCents, language)}</strong></div><p className="mt-2 text-xs text-slate-500">{en ? 'One-time full payment. No subscription.' : 'Egyszeri teljes fizetés. Nem előfizetés.'}</p></> : <p className="text-sm text-slate-500" role="status">{eligibleDate && eligibleTime && extrasValid && selection.hotelName ? (en ? 'Calculating the confirmed total…' : 'A pontos végösszeg számítása…') : (en ? 'Choose a departure and enter your hotel to see the total.' : 'A transzferrel és kuponnal együtt számolt végösszeghez válassz indulást minden programhoz, és írd be a szállodát.')}</p>}</div>
      <div className="mb-4 rounded-xl bg-slate-50 p-3">
        <Field label={en ? 'Coupon code (optional)' : 'Kuponkód (nem kötelező)'}><input value={couponInput} disabled={submitting} maxLength={48} autoComplete="off" className={inputClass} onChange={e=>setCouponInput(e.target.value)} /></Field>
        <button type="button" className="mt-2 text-sm font-bold text-sky-800" disabled={submitting || !couponInput.trim()} onClick={()=>setCouponCode(couponInput.trim().toUpperCase())}>{en ? 'Apply coupon' : 'Kupon alkalmazása'}</button>
        {couponCode && <button type="button" className="ml-4 text-sm text-slate-600 underline" disabled={submitting} onClick={()=>{setCouponCode('');setCouponInput('')}}>{en ? 'Remove' : 'Eltávolítás'}</button>}
      </div>
      {(error || quoteError) && <div className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">{error || quoteError}</div>}
      <button type="submit" disabled={submitting || !currentQuote || !eligibleDate || !eligibleTime || !extrasValid || !termsAccepted || !validTerms} className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-base font-bold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none">{submitting ? <Loader2 size={20} className="animate-spin" /> : <CreditCard size={20} />}{en ? 'Pay and book' : 'Fizetés és foglalás'}</button>
      <div className="mt-4 flex items-start gap-2 text-xs leading-5 text-slate-500"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-600" /><p>{en ? 'Payment takes place on Whop’s secure checkout. Your booking is confirmed only after verified payment. We do not store card details.' : 'A fizetés a Whop biztonságos fizetőoldalán történik. A foglalás az ellenőrzött sikeres fizetés után válik véglegessé. Bankkártyaadatokat nem tárolunk.'}</p></div>
    </aside>
  </form>
}
function ProgramPicker({catalog,selected,en,disabled,onPick}:{catalog:BookingProgram[];selected:string;en:boolean;disabled:boolean;onPick:(id:string)=>void}) {
  const [open,setOpen]=useState(false);const [search,setSearch]=useState('')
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
function Step({ number, title }: { number: string; title: string }) { return <h2 className="flex items-center gap-3 text-lg font-bold text-slate-900"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-black text-sky-800">{number}</span>{title}</h2> }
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
