export type BookingProgram = {
  id: string
  slug: string
  name: string
  currency: 'EUR'
  adultPriceCents: number
  childPriceCents: number | null
  infantPriceCents: number | null
  childLabel?: string
  infantLabel?: string
  cancellationTerms?: string
  termsVersion?: string
  operatingWeekdays: number[]
  departureTimes: string[]
  bookingLeadMinutes: number
}
export type BookingQuote = { offers?: { discountCents:number; eligiblePeople:number; airportTransfer:boolean }; transferPending?: boolean; transferZone?: string; termsVersion?: string; cancellationTerms?: string; totalCents: number; currency: 'EUR'; lineItems?: { label: string; amountCents: number }[] }
export type BookingStatus = {
  bookingId: string
  programId?: string
  excursionDate?: string
  departureTime?: string
  canReschedule?: boolean
  canStartNewBooking?: boolean
  checkoutDisabled?: boolean
  bookingStatus: string
  paymentStatus: string
  bookingCode?: string
  transferPending?: boolean
  totalCents: number
  currency: 'EUR'
  startsAt?: string
  checkoutUrl?: string
}
export type PendingBooking = { idempotencyKey: string; statusToken: string; bookingId?: string; fingerprint: string }
const storageKey = 'hurghada-pending-card-booking-v1'
const receiptStoragePrefix = 'hurghada-booking-receipt-v1:'
let capturedReceipt: PendingBooking | null = null

export class BookingRequestError extends Error { code: string; status: number; constructor(message: string, code: string, status: number) { super(message); this.code = code; this.status = status } }

export async function bookingRequest<T>(action: string, options: RequestInit = {}, params: Record<string, string> = {}): Promise<T> {
  const search = new URLSearchParams({ action, ...params })
  const response = await fetch(`/api/booking?${search}`, { signal: AbortSignal.timeout(30000), ...options, headers: { 'Content-Type': 'application/json', ...options.headers } })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const message = typeof data?.error === 'string' ? data.error : 'Az online foglalás most nem érhető el. Kérjük, próbáld újra később.'
    throw new BookingRequestError(message, typeof data?.code === 'string' ? data.code : 'UNKNOWN', response.status)
  }
  return data as T
}
export function eur(cents: number, language = 'hu') {
  return new Intl.NumberFormat(language === 'en' ? 'en-IE' : 'hu-HU', { style: 'currency', currency: 'EUR' }).format(cents / 100)
}
export const dateOnlyDeparture = (times: string[]) => times.length === 1 && times[0] === '00:00'

export function localDeparture(value: string, language = 'hu') {
  const date = new Date(value)
  const timeZone = 'Africa/Cairo'
  const locale = language === 'en' ? 'en-GB' : 'hu-HU'
  const onlyDate = new Intl.DateTimeFormat('en-GB', { hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZone }).format(date) === '00:00'
  const label = new Intl.DateTimeFormat(locale, { dateStyle:'full', ...(onlyDate ? {} : {timeStyle:'short'}), timeZone }).format(date)
  return onlyDate ? label + (language === 'en' ? ' · time to be confirmed' : ' · időpont egyeztetéssel') : label
}
export function randomStatusToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
export function isWhopCheckoutUrl(value: string) {
  try { const url = new URL(value); return url.protocol === 'https:' && (url.hostname === 'whop.com' || url.hostname === 'www.whop.com') && !url.username && !url.password } catch { return false }
}
export function readPendingBooking(): PendingBooking | null {
  try {
    const item = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
    if (typeof item?.idempotencyKey !== 'string' || !/^[a-f0-9]{64}$/.test(item?.statusToken ?? '') || typeof item?.fingerprint !== 'string') return null
    return item as PendingBooking
  } catch { return null }
}
export function savePendingBooking(item: PendingBooking) { sessionStorage.setItem(storageKey, JSON.stringify(item)) }
export function clearPendingBooking() { sessionStorage.removeItem(storageKey) }
export async function requestFingerprint(value: unknown) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
export function statusIsConfirmed(status: Pick<BookingStatus, 'bookingStatus' | 'paymentStatus'>) {
  return status.bookingStatus === 'confirmed' && ['paid', 'succeeded'].includes(status.paymentStatus)
}

export function calendarDate(value: Date) { return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}` }
export function cairoToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const part = (name: string) => parts.find((item) => item.type === name)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}
export function isOperatingDate(date: Date, weekdays: number[], today = cairoToday()) {
  return calendarDate(date) >= today && weekdays.includes(date.getDay())
}

// Receipt access is kept separate from an unfinished checkout. Opening an older
// receipt must never lose the recovery key for a different pending payment.
export function readBookingAccess(): PendingBooking | null {
  const receiptId = new URLSearchParams(window.location.search).get('receipt')
  if (!receiptId) return readPendingBooking()
  if (capturedReceipt?.bookingId === receiptId) return capturedReceipt
  try {
    const item = JSON.parse(sessionStorage.getItem(`${receiptStoragePrefix}${receiptId}`) ?? 'null')
    if (item?.bookingId === receiptId && /^[a-f0-9]{64}$/.test(item?.statusToken ?? '')) return item as PendingBooking
  } catch { /* A receipt can still be reopened from its original email link. */ }
  return null
}
export function saveBookingAccess(item: PendingBooking) {
  if (item.fingerprint === 'receipt-access') return
  savePendingBooking(item)
}
export function clearCompletedBookingAccess(item: PendingBooking) {
  const current = readPendingBooking()
  if (current && (current.idempotencyKey === item.idempotencyKey || (item.bookingId && current.bookingId === item.bookingId))) clearPendingBooking()
}

// Fragments never reach HTTP logs or referrers. Remove the secret before the app
// renders, including when browser storage is disabled.
export function captureBookingReceiptLink() {
  if (window.location.pathname !== '/foglalas/allapot' || !window.location.hash) return
  const params = new URLSearchParams(window.location.hash.slice(1))
  const bookingId = params.get('booking')
  const statusToken = params.get('token')
  if (bookingId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId) && statusToken && /^[0-9a-f]{64}$/.test(statusToken)) {
    capturedReceipt = { bookingId, statusToken, idempotencyKey: crypto.randomUUID(), fingerprint: 'receipt-access' }
    try { sessionStorage.setItem(`${receiptStoragePrefix}${bookingId}`, JSON.stringify(capturedReceipt)) } catch { /* In-memory access remains usable for this tab. */ }
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?receipt=${encodeURIComponent(bookingId)}`)
  }
}


// Cairo wall time from IANA local parts; the database remains authoritative.
export function cairoDepartureMs(date: string, time: string) {
  const target = Date.parse(`${date}T${time}:00Z`)
  if (!Number.isFinite(target)) return NaN
  const formatter = new Intl.DateTimeFormat('en-CA', {timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  const at = (value: number) => {
    const p = Object.fromEntries(formatter.formatToParts(value).map(x=>[x.type,x.value]))
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`)
  }
  let candidate = target
  for (let i=0;i<3;i++) candidate += target - at(candidate)
  return at(candidate) === target ? candidate : NaN
}
export function bookableTimes(date: Date, times: string[], leadMinutes: number, now = Date.now()) {
  return times.filter(t=>cairoDepartureMs(calendarDate(date),t) > now + leadMinutes * 60000)
}
