import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import BookingCalendar from '../../src/components/BookingCalendar'

describe('booking calendar rendering', () => {
 it('disables every day when there are no operating days', () => {
  const html=renderToStaticMarkup(<BookingCalendar weekdays={[]} onSelect={()=>{}} />)
  const buttons=html.match(/<button[^>]+class="[^"]*h-10 w-10[^>]+>/g) ?? []
  expect(buttons.length).toBeGreaterThan(27)
  expect(buttons.every(button=>button.includes('disabled=""'))).toBe(true)
 })
 it('disables every day during checkout', () => {
  const html=renderToStaticMarkup(<BookingCalendar weekdays={[0,1,2,3,4,5,6]} onSelect={()=>{}} disabled />)
  const buttons=html.match(/<button[^>]+class="[^"]*h-10 w-10[^>]+>/g) ?? []
  expect(buttons.length).toBeGreaterThan(27)
  expect(buttons.every(button=>button.includes('disabled=""'))).toBe(true)
 })
})
