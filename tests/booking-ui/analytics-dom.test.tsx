import { JSDOM } from 'jsdom'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SiteAnalytics from '../../src/components/SiteAnalytics'
import { LanguageProvider } from '../../src/lib/i18n'
import { visitKey } from '../../src/lib/siteAnalytics'

describe('consent in the mounted visitor flow', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('sends nothing before opt-in, records allowed public paths, and stops after opting out', async () => {
    const dom = new JSDOM('<div id="root"></div>', { url: 'https://www.hurghadaprogramok.hu/programok?utm_source=facebook', pretendToBeVisual: true })
    for (const key of ['window', 'document', 'navigator', 'location', 'localStorage', 'sessionStorage', 'Element'] as const) vi.stubGlobal(key, dom.window[key])
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const tracked = vi.fn(async () => new Response('{"ok":true}'))
    vi.stubGlobal('fetch', tracked)
    const root = createRoot(document.getElementById('root')!)
    const show = async (path: string) => {
      await act(async () => root.render(<MemoryRouter key={path} initialEntries={[path]}><LanguageProvider><SiteAnalytics /></LanguageProvider></MemoryRouter>))
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)) })
    }
    const click = async (label: string) => {
      await act(async () => Array.from(document.querySelectorAll('button')).find(b => b.textContent === label)!.click())
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)) })
    }
    try {
      await show('/programok')
      expect(tracked).not.toHaveBeenCalled()
      expect(sessionStorage.getItem(visitKey)).toBeNull()
      expect(document.querySelector('aside')).toBeNull()
      expect(document.body.textContent).not.toContain('Mérés engedélyezése')
      await click('Statisztikai beállítások')
      expect(document.querySelector('aside')?.className).not.toMatch(/fixed|sticky/)
      await click('Bezárás')
      expect(tracked).not.toHaveBeenCalled()
      expect(document.querySelector('aside')).toBeNull()
      await click('Statisztikai beállítások')
      await click('Mérés engedélyezése')
      expect(tracked).toHaveBeenCalledTimes(1)
      const [, req] = tracked.mock.calls[0] as unknown as [string, RequestInit]
      expect(JSON.parse(String(req.body))).toMatchObject({ path: '/programok', source: 'Facebook', open: true })
      await show('/foglalas/allapot')
      expect(tracked).toHaveBeenCalledTimes(1)
      expect(document.querySelector('aside')).toBeNull()
      await show('/program/super-safari')
      expect(tracked).toHaveBeenCalledTimes(2)
      await click('Statisztikai beállítások')
      await click('Nem kérem')
      await show('/kapcsolat')
      expect(tracked).toHaveBeenCalledTimes(2)
      expect(sessionStorage.getItem(visitKey)).toBeNull()
    } finally {
      await act(async () => root.unmount())
      dom.window.close()
    }
  })
})
