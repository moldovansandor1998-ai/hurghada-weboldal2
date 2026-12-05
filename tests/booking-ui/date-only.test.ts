import { describe, expect, it } from 'vitest'
import { bookableTimes, dateOnlyDeparture, localDeparture } from '../../src/lib/bookingClient'

describe('date-only excursions', () => {
  it('does not show the internal start-of-day value as the pickup time', () => {
    expect(dateOnlyDeparture(['00:00'])).toBe(true)
    const ui = localDeparture('2026-12-15T22:00:00+00:00')
    expect(ui).toContain('időpont egyeztetéssel')
    expect(ui).not.toContain('00:00')
    expect(localDeparture('2026-12-16T06:00:00+00:00')).toContain('8:00')
  })
  it('applies the minimum 14 hours from the start of the selected Cairo day', () => {
    const day = new Date(2026,11,16,12)
    expect(bookableTimes(day,['00:00'],840,Date.parse('2026-12-15T07:59:59Z'))).toEqual(['00:00'])
    expect(bookableTimes(day,['00:00'],840,Date.parse('2026-12-15T08:00:00Z'))).toEqual([])
  })
})
