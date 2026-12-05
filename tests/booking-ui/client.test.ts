import { describe, it, expect, vi, afterEach } from 'vitest'
import { isOperatingDate, cairoToday, calendarDate, isWhopCheckoutUrl, statusIsConfirmed, readPendingBooking, savePendingBooking, clearPendingBooking, bookingRequest, captureBookingReceiptLink, readBookingAccess, saveBookingAccess, clearCompletedBookingAccess } from '../../src/lib/bookingClient'

afterEach(() => vi.unstubAllGlobals())
describe('booking UI safety helpers', () => {
  it('permits operating weekdays only and rejects past dates', () => {
    expect(isOperatingDate(new Date(2030, 0, 7), [1, 3], '2030-01-01')).toBe(true)
    expect(isOperatingDate(new Date(2030, 0, 8), [1, 3], '2030-01-01')).toBe(false)
    expect(isOperatingDate(new Date(2030, 0, 7), [1, 3], '2030-01-08')).toBe(false)
    expect(isOperatingDate(new Date(2030, 0, 8), [0,1,2,3,4,5,6], '2030-01-01')).toBe(true)
  })
  it('uses Cairo calendar day across UTC midnight boundaries', () => {
    expect(cairoToday(new Date('2030-01-01T22:30:00Z'))).toBe('2030-01-02')
    expect(calendarDate(new Date(2030, 0, 2))).toBe('2030-01-02')
  })
  it('confirms only a confirmed booking AND settled payment', () => {
    for (const bookingStatus of ['pending_payment','needs_review','confirmed']) for (const paymentStatus of ['pending','failed','cancelled','paid','succeeded']) {
      expect(statusIsConfirmed({ bookingStatus, paymentStatus })).toBe(bookingStatus === 'confirmed' && ['paid','succeeded'].includes(paymentStatus))
    }
  })
  it('allows only secure exact Whop domains without URL credentials', () => {
    expect(isWhopCheckoutUrl('https://whop.com/checkout/x')).toBe(true)
    for (const url of ['http://whop.com/checkout/x','https://whop.com.evil.test','https://evil.test/whop.com','javascript:alert(1)','https://user:pass@whop.com/x']) expect(isWhopCheckoutUrl(url)).toBe(false)
  })
  it('preserves recoverable attempt but rejects corrupt browser storage', () => {
    const map = new Map<string,string>()
    vi.stubGlobal('sessionStorage', {getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>map.set(k,v),removeItem:(k:string)=>map.delete(k)})
    const attempt = { idempotencyKey:'key',statusToken:'a'.repeat(64),fingerprint:'fingerprint' }
    savePendingBooking(attempt); expect(readPendingBooking()).toEqual(attempt)
    clearPendingBooking(); expect(readPendingBooking()).toBeNull()
    map.set('hurghada-pending-card-booking-v1','{'); expect(readPendingBooking()).toBeNull()
  })
  it('does not turn failed API responses into booking success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({error:'Checkout unavailable'}),{status:503})))
    await expect(bookingRequest('checkout',{method:'POST'})).rejects.toThrow('Checkout unavailable')
  })
})

describe('receipt recovery', () => {
  it('captures valid credentials from fragment and immediately removes the secret', () => {
    const map = new Map<string,string>()
    vi.stubGlobal('sessionStorage', {getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>map.set(k,v)})
    const replaceState=vi.fn()
    const bookingId='12345678-1234-4123-8123-123456789abc'
    vi.stubGlobal('window',{location:{pathname:'/foglalas/allapot',search:`?receipt=${bookingId}`,hash:`#booking=${bookingId}&token=${'a'.repeat(64)}`},history:{state:null,replaceState}})
    captureBookingReceiptLink()
    expect(readBookingAccess()).toMatchObject({bookingId,statusToken:'a'.repeat(64),fingerprint:'receipt-access'})
    expect(readPendingBooking()).toBeNull()
    expect(replaceState).toHaveBeenCalledWith(null,'',`/foglalas/allapot?receipt=${bookingId}`)
  })
  it('ignores malformed credentials without replacing an existing pending attempt', () => {
    const setItem=vi.fn(),replaceState=vi.fn()
    vi.stubGlobal('sessionStorage',{setItem})
    vi.stubGlobal('window',{location:{pathname:'/foglalas/allapot',hash:'#booking=bad&token=bad'},history:{replaceState}})
    captureBookingReceiptLink()
    expect(setItem).not.toHaveBeenCalled()
    expect(replaceState).not.toHaveBeenCalled()
  })
  it('opening and clearing an old receipt cannot overwrite a different pending checkout', () => {
    const map=new Map<string,string>()
    vi.stubGlobal('sessionStorage',{getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>map.set(k,v),removeItem:(k:string)=>map.delete(k)})
    const ongoing={idempotencyKey:'ongoing',statusToken:'b'.repeat(64),fingerprint:'ongoing',bookingId:'another-booking'}
    savePendingBooking(ongoing)
    const bookingId='12345678-1234-4123-8123-123456789abd'
    vi.stubGlobal('window',{location:{pathname:'/foglalas/allapot',search:`?receipt=${bookingId}`,hash:`#booking=${bookingId}&token=${'a'.repeat(64)}`},history:{state:null,replaceState:vi.fn()}})
    captureBookingReceiptLink()
    const receipt=readBookingAccess()!
    expect(receipt.bookingId).toBe(bookingId)
    expect(readPendingBooking()).toEqual(ongoing)
    saveBookingAccess(receipt)
    clearCompletedBookingAccess(receipt)
    expect(readPendingBooking()).toEqual(ongoing)
    clearCompletedBookingAccess(ongoing)
    expect(readPendingBooking()).toBeNull()
  })
  it('removes receipt secret and retains in-memory access when storage is disabled', () => {
    vi.stubGlobal('sessionStorage',{setItem:()=>{throw new Error('Storage disabled')},getItem:()=>{throw new Error('Storage disabled')}})
    const bookingId='12345678-1234-4123-8123-123456789abe',replaceState=vi.fn()
    vi.stubGlobal('window',{location:{pathname:'/foglalas/allapot',search:`?receipt=${bookingId}`,hash:`#booking=${bookingId}&token=${'c'.repeat(64)}`},history:{state:null,replaceState}})
    expect(()=>captureBookingReceiptLink()).not.toThrow()
    expect(replaceState).toHaveBeenCalledWith(null,'',`/foglalas/allapot?receipt=${bookingId}`)
    expect(readBookingAccess()).toMatchObject({bookingId,statusToken:'c'.repeat(64)})
  })

})
