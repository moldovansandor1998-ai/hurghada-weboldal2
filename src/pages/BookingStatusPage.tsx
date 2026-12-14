import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, CalendarDays, CheckCircle2, Loader2, RefreshCw } from 'lucide-react'
import { useLanguage } from '@/lib/i18n'
import BookingCalendar from '@/components/BookingCalendar'
import { bookingRequest, calendarDate, clearCompletedBookingAccess, dateOnlyDeparture, eur, isWhopCheckoutUrl, localDeparture, readBookingAccess, saveBookingAccess, statusIsConfirmed } from '@/lib/bookingClient'
import type { BookingProgram, BookingStatus } from '@/lib/bookingClient'

export default function BookingStatusPage() {
  const { language } = useLanguage()
  const en = language === 'en'
  const [pending] = useState(readBookingAccess)
  const [status, setStatus] = useState<BookingStatus | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [program, setProgram] = useState<BookingProgram | null>(null)
  const [date, setDate] = useState<Date | undefined>()
  const [time, setTime] = useState('')
  const [changing, setChanging] = useState(false)
  const [notice, setNotice] = useState('')
  const [canClear, setCanClear] = useState(false)
  const confirmed = Boolean(status && statusIsConfirmed(status))
  const terminal = confirmed || status?.canStartNewBooking === true

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (!pending) return
    setLoading(true)
    try {
      const result = await bookingRequest<BookingStatus>('status', { signal, headers: { Authorization: `Bearer ${pending.statusToken}` } }, pending.bookingId ? { bookingId: pending.bookingId } : { idempotencyKey: pending.idempotencyKey })
      setStatus(result); setError('')
      if (result.bookingId) saveBookingAccess({ ...pending, bookingId: result.bookingId })
      setCanClear(result.canStartNewBooking === true)
    } catch (cause) { if (!signal?.aborted) setError(cause instanceof Error ? cause.message : 'A fizetés állapota nem ellenőrizhető.') }
    finally { if (!signal?.aborted) setLoading(false) }
  }, [pending])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => void refresh(controller.signal), 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [refresh])
  useEffect(() => {
    if (terminal || !pending) return
    const controller = new AbortController()
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(controller.signal) }, 5000)
    return () => { clearInterval(timer); controller.abort() }
  }, [terminal, pending, refresh])
  useEffect(() => {
    if (!status?.canReschedule || !status.programId) return
    const controller = new AbortController()
    bookingRequest<{ programs: BookingProgram[] }>('catalog', { signal: controller.signal })
      .then((data) => setProgram(data.programs.find((item) => item.id === status.programId) ?? null))
      .catch(() => { /* Status remains available when calendar loading fails. */ })
    return () => controller.abort()
  }, [status?.programId, status?.canReschedule])

  async function changeDate() {
    if (!date || !time || !status || !pending || changing) return
    setChanging(true); setNotice(''); setError('')
    try {
      await bookingRequest('reschedule', { method: 'POST', headers: { Authorization: `Bearer ${pending.statusToken}` }, body: JSON.stringify({ bookingId: status.bookingId, excursionDate: calendarDate(date), departureTime: time }) })
      await refresh()
      setNotice(en ? 'Your excursion date has been changed.' : 'A program időpontját módosítottuk.')
      setDate(undefined); setTime('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Az időpont nem módosítható.') }
    finally { setChanging(false) }
  }

  return <main className="min-h-screen bg-slate-50 px-4 pb-16 pt-24 sm:px-6"><div className="mx-auto max-w-2xl rounded-3xl border bg-white p-6 shadow-sm sm:p-9">
    {confirmed ? <CheckCircle2 className="mb-5 h-12 w-12 text-emerald-600" /> : (error || !pending || terminal) ? <AlertTriangle className="mb-5 h-12 w-12 text-amber-600" /> : <Loader2 className="mb-5 h-12 w-12 animate-spin text-sky-600" />}
    <h1 className="text-3xl font-black text-slate-900">{confirmed ? (en ? 'Your booking is confirmed' : 'A foglalásod visszaigazoltuk') : (en ? 'Booking and payment status' : 'Foglalás és fizetés állapota')}</h1>
    {!pending ? <p className="mt-4 leading-7 text-slate-600">{en ? 'We cannot access this booking in this browser. Open this page in the same browser tab you used for payment, or contact us with your payment receipt. Do not pay again before checking the original payment.' : 'Ebben a böngészőben nem érhető el a foglalásod. Nyisd meg az oldalt abban a böngészőlapon, ahol a fizetést indítottad, vagy keress minket a fizetési bizonylattal. Az eredeti fizetés ellenőrzése előtt ne fizess újra.'}</p> : <>
      {!confirmed && <p className="mt-4 leading-7 text-slate-600">{en ? 'Returning from checkout alone does not confirm payment. This page checks the verified payment and booking status.' : 'A fizetőoldalról való visszatérés önmagában nem igazolja a fizetést. Itt az ellenőrzött fizetési és foglalási állapot látható.'}</p>}
      {status && <div className="my-6 space-y-3 rounded-2xl bg-slate-50 p-5 text-sm"><Row label={en ? 'Booking reference' : 'Foglalási kód'} value={status.bookingCode || '—'} /><Row label={en ? 'Total' : 'Végösszeg'} value={status.transferPending ? (en ? 'Transfer fee to be confirmed' : 'A transzferdíjat egyeztetjük') : eur(status.totalCents, language)} />{status.startsAt && <Row label={en ? 'Departure in Egypt' : 'Indulás Egyiptomban'} value={localDeparture(status.startsAt, language)} />}<Row label={en ? 'Payment' : 'Fizetés'} value={stateLabel(status.paymentStatus, en)} /><Row label={en ? 'Booking' : 'Foglalás'} value={stateLabel(status.bookingStatus, en)} /></div>}
      {confirmed && <p className="text-sm leading-6 text-slate-600">{en ? 'Keep your booking reference. We send the exact hotel pick-up time on WhatsApp around 20:00–21:00 Egypt time the evening before the excursion.' : 'Őrizd meg a foglalási kódot. A pontos szállodai felvételi időt a program előtti este, egyiptomi idő szerint 20:00–21:00 körül küldjük WhatsAppon.'}</p>}
      {status?.bookingStatus === 'needs_review' && <p className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">{en ? 'Your payment needs review before the excursion can be confirmed. Please do not pay again. Contact us with the booking reference.' : 'A fizetésed ellenőrzést igényel, ezért a program még nincs visszaigazolva. Ne fizess újra. Keress minket a foglalási kóddal.'}</p>}
      {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      <div className="mt-6 flex flex-wrap gap-3"><button onClick={() => void refresh()} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold text-sky-700 disabled:opacity-50"><RefreshCw size={17} className={loading ? 'animate-spin' : ''} />{en ? 'Refresh status' : 'Állapot frissítése'}</button>{!terminal && !status?.checkoutDisabled && status?.checkoutUrl && isWhopCheckoutUrl(status.checkoutUrl) && <a href={status.checkoutUrl} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white">{en ? 'Continue payment' : 'Fizetés folytatása'}<ArrowRight size={17} /></a>}</div>
      {confirmed && status?.canReschedule && program && <section className="mt-8 border-t pt-6"><h2 className="flex items-center gap-2 text-lg font-bold"><CalendarDays className="text-sky-600" size={20} />{en ? 'Change the date' : 'Időpont módosítása'}</h2><p className="my-3 text-sm leading-6 text-slate-600">{en ? 'Date changes are available at least 24 hours before the current departure, for an operating day of the same excursion.' : 'A jelenlegi indulás előtt legalább 24 órával átteheted a foglalást ugyanennek a programnak egy másik indulási napjára.'}</p><BookingCalendar selected={date} onSelect={d=>{setDate(d);if(dateOnlyDeparture(program.departureTimes))setTime(d?program.departureTimes[0]:'')}} weekdays={program.operatingWeekdays} disabled={changing} />{dateOnlyDeparture(program.departureTimes) ? <p className="mt-3 text-sm">{en?'Exact time arranged on WhatsApp.':'A pontos indulást WhatsAppon egyeztetjük.'}</p> : <label className="mt-4 block text-sm font-semibold">{en ? 'Departure, Egypt local time' : 'Indulás, egyiptomi helyi idő'}<select required value={time} onChange={(event) => setTime(event.target.value)} disabled={changing} className="mt-2 min-h-12 w-full rounded-xl border px-3"><option value="">{en ? 'Choose a time' : 'Válassz időpontot'}</option>{program.departureTimes.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>}<button type="button" disabled={!date || !time || changing} onClick={() => void changeDate()} className="mt-4 min-h-12 rounded-xl bg-sky-600 px-5 font-bold text-white disabled:opacity-40">{changing ? (en ? 'Saving…' : 'Mentés…') : (en ? 'Confirm new date' : 'Új időpont megerősítése')}</button></section>}
      {confirmed && status?.canReschedule === false && <p className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{en ? 'To request a date change, contact us on WhatsApp with your booking reference at least 24 hours before the relevant excursion departs.' : 'Időpont-módosításhoz legalább 24 órával az érintett program indulása előtt írj WhatsAppon a foglalási szám megadásával.'}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
      {canClear && <Link to="/foglalas" onClick={() => clearCompletedBookingAccess(pending)} className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-sky-700 underline underline-offset-4">{en ? 'Start another booking' : 'Újabb foglalás indítása'}<ArrowRight size={16} /></Link>}
    </>}
    <Link to="/" className="mt-7 block text-sm text-slate-500 underline underline-offset-4">{en ? 'Back to home' : 'Vissza a főoldalra'}</Link>
  </div></main>
}
function Row({ label, value }: { label: string; value: string }) { return <div className="flex flex-wrap justify-between gap-2"><span className="text-slate-500">{label}</span><strong className="text-slate-800">{value}</strong></div> }
function stateLabel(state: string, en: boolean) { const labels: Record<string, [string, string]> = { cash_on_site: ['Helyszíni készpénz / ajándék', 'Cash on arrival / free'], confirmed: ['Visszaigazolva', 'Confirmed'], paid: ['Sikeres fizetés', 'Paid'], succeeded: ['Sikeres fizetés', 'Paid'], pending: ['Folyamatban', 'Pending'], held: ['Fizetésre vár', 'Awaiting payment'], partially_refunded: ['Részben visszatérítve', 'Partially refunded'], pending_payment: ['Fizetésre vár', 'Awaiting payment'], awaiting_payment: ['Fizetésre vár', 'Awaiting payment'], processing: ['Feldolgozás alatt', 'Processing'], failed: ['Sikertelen fizetés', 'Payment failed'], cancelled: ['Törölve', 'Cancelled'], refunded: ['Visszatérítve', 'Refunded'], needs_review: ['Ellenőrzés alatt', 'Under review'], exception: ['Ellenőrzés alatt', 'Under review'] }; return labels[state]?.[en ? 1 : 0] ?? (en ? 'Checking' : 'Ellenőrzés alatt') }
