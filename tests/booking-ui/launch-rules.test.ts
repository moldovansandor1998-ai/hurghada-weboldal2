import { expect, it } from 'vitest'
import { bookableTimes, cairoDepartureMs } from '../../src/lib/bookingClient'
import { hotelZone, normalizeWhatsApp } from '../../server/booking-hotels.js'
import { calculateQuote, parseSelection } from '../../server/booking-core.js'
it('closes 14 hours before departure in Cairo and leaves a later slot open',()=>{
  const day = new Date(2027, 0, 10, 12)
  expect(cairoDepartureMs('2027-01-10','08:00')).toBe(Date.parse('2027-01-10T06:00:00Z'))
  expect(bookableTimes(day,['08:00','14:00'],840,Date.parse('2027-01-09T15:59:59Z'))).toEqual(['08:00','14:00'])
  expect(bookableTimes(day,['08:00','14:00'],840,Date.parse('2027-01-09T16:00:00Z'))).toEqual(['14:00'])
})
it('closes the 72-hour window and observes Cairo summer time',()=>{
  const day=new Date(2027,6,10,12)
  expect(cairoDepartureMs('2027-07-10','08:00')).toBe(Date.parse('2027-07-10T05:00:00Z'))
  expect(bookableTimes(day,['08:00'],4320,Date.parse('2027-07-07T05:00:00Z'))).toEqual([])
})
it('accepts Hungarian local numbers and ignores a caller supplied hotel zone',()=>{
  expect(normalizeWhatsApp('06 30 123 4567')).toBe('+36301234567')
  expect(normalizeWhatsApp('0036-30-123-4567')).toBe('+36301234567')
  expect(normalizeWhatsApp('061')).toBeNull()
  const x = {programId:'11111111-1111-4111-8111-111111111111',excursionDate:'2027-02-01',departureTime:'08:00',adults:5,children:0,infants:0,hotelName:'Makadi Palace Hotel',transferZone:'hurghada'}
  const parsed = parseSelection(x)
  expect(parsed.transferZone).toBe('makadi')
  expect(calculateQuote({adult_price_cents:4200},parsed).totalCents).toBe(22500)
  expect(hotelZone('Pickalbatros White Beach Resort')).toBe('hurghada')
  expect(hotelZone('Hurghada Makadi Safaga')).toBe('needs_review')
  const unknown=calculateQuote({adult_price_cents:4200},parseSelection({...x,hotelName:'Different Hotel'}))
  expect(unknown.transferPending).toBe(true)
  expect(unknown.totalCents).toBe(21000)
})
it('does not confuse same-brand or Safaga Road properties',()=>{
  expect(hotelZone('JAZ Aquamarine')).toBe('hurghada')
  expect(hotelZone('JAZ Aquaviva')).toBe('makadi')
  expect(hotelZone('The Grand Palace')).toBe('hurghada')
  expect(hotelZone('Grand Makadi')).toBe('makadi')
  expect(hotelZone('Some Resort, Safaga Road, Hurghada')).toBe('needs_review')
  expect(hotelZone('Palace')).toBe('needs_review')
})
it('keeps next-day Jeep Safari bookable at 23:00 Cairo time',()=>{
  expect(bookableTimes(new Date(2027,0,10,12),['14:00'],840,Date.parse('2027-01-09T21:00:00Z'))).toEqual(['14:00'])
})
