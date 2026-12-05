import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useLanguage } from '@/lib/i18n'
import { choicesKey, savedChoice, saveChoice, getVisit, touchVisit, forgetVisit, type AnalyticsChoice } from '@/lib/siteAnalytics'
import { indexablePaths } from '@/lib/seo'

const publicPaths = new Set(indexablePaths)
const endpoint = '/api/booking?action=site-analytics'
const activeWindow = 60000

function measure(path: string) {
  let visit = getVisit(), id = crypto.randomUUID()
  let start: number | null = null, active = 0, engagedUntil = performance.now() + activeWindow
  let seen = false, whatsapp = false, opened = false, sending = false, lastSeconds = -1, lastContact = false, pageHidden = false
  const canCount = () => !pageHidden && document.visibilityState === 'visible'
  const time = () => Math.min(1800, Math.floor((active + (start === null ? 0 : Math.max(0, Math.min(performance.now(), engagedUntil) - start))) / 1000))
  const post = (flush = false) => {
    if (!seen) return
    const seconds = time()
    if ((sending && !flush) || (opened && lastSeconds === seconds && lastContact === whatsapp)) return
    const thisId = id, clicked = whatsapp
    sending = true
    void fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      credentials: 'omit', referrerPolicy: 'origin', keepalive: true,
      body: JSON.stringify({ id, visit: visit.id, source: visit.source, path, seconds, whatsapp, open: !opened }),
    }).then(response => {
      if (response.ok && id === thisId) {
        opened = true
        if (seconds >= lastSeconds) lastSeconds = seconds
        lastContact ||= clicked
      }
    }).catch(() => {}).finally(() => { if (id === thisId) sending = false })
  }
  const stop = () => {
    if (start === null) return
    active += Math.max(0, Math.min(performance.now(), engagedUntil) - start)
    start = null
  }
  const engage = () => {
    const now = performance.now()
    if (!canCount()) return
    if (Date.now() - visit.touched >= 30 * 60000) {
      stop(); post(true)
      visit = getVisit(); id = crypto.randomUUID()
      active = 0; opened = false; sending = false; lastSeconds = -1; lastContact = false; whatsapp = false
    }
    if (start !== null && now >= engagedUntil) stop()
    seen = true
    engagedUntil = now + activeWindow
    start ??= now
    touchVisit(visit)
    if (!opened) post()
  }
  const visibility = () => {
    if (canCount()) engage()
    else { stop(); post(true) }
  }
  const onHide = () => { pageHidden = true; stop(); post(true) }
  const onShow = () => { pageHidden = false; visibility() }
  const onClick = (event: MouseEvent) => {
    if (!event.isTrusted || !canCount()) return
    const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null
    if (anchor && /^(https:\/\/)(?:wa\.me|(?:api\.|web\.)?whatsapp\.com)\//i.test(anchor.getAttribute('href') || '')) {
      whatsapp = true
      post(true)
    }
  }
  const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const
  let interactedAt = -1000
  const input = (event: Event) => {
    const now = performance.now()
    if (!event.isTrusted || now - interactedAt < 1000) return
    interactedAt = now
    engage()
  }
  events.forEach(event => window.addEventListener(event, input, { passive: true }))
  document.addEventListener('visibilitychange', visibility)
  document.addEventListener('click', onClick, true)
  window.addEventListener('pagehide', onHide)
  window.addEventListener('pageshow', onShow)
  const timer = window.setInterval(() => {
    if (canCount() && start !== null && performance.now() < engagedUntil) touchVisit(visit)
    post()
  }, 30000)
  // React's development remount and tabs opened in the background don't emit a duplicate view.
  const initial = window.setTimeout(visibility, 0)
  return (withdraw = false) => {
    window.clearTimeout(initial); window.clearInterval(timer)
    events.forEach(event => window.removeEventListener(event, input))
    document.removeEventListener('visibilitychange', visibility)
    document.removeEventListener('click', onClick, true)
    window.removeEventListener('pagehide', onHide); window.removeEventListener('pageshow', onShow)
    if (!withdraw && (opened || start !== null)) { stop(); post(true) }
  }
}

export default function SiteAnalytics() {
  const { pathname } = useLocation()
  const { language } = useLanguage()
  const en = language === 'en'
  const isPublic = publicPaths.has(pathname)
  const [choice, setChoice] = useState<AnalyticsChoice>(null)
  const [ready, setReady] = useState(false)
  const [settings, setSettings] = useState(false)
  useEffect(() => {
    const read = () => { setChoice(savedChoice()); setReady(true) }
    const sync = (event: StorageEvent) => { if (!event.key || event.key === choicesKey) read() }
    read()
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useEffect(() => {
    if (choice !== 'allow' || !isPublic || !crypto.randomUUID) { if (choice !== 'allow') forgetVisit(); return }
    const close = measure(pathname)
    return () => close(savedChoice() === 'deny')
  }, [choice, isPublic, pathname])
  if (!isPublic || !ready) return null
  const choose = (next: 'allow' | 'deny') => { saveChoice(next); setChoice(next); setSettings(false) }
  if (choice && !settings) return <div className="border-t border-slate-200 bg-slate-50 py-2 text-center">
    <button type="button" onClick={() => setSettings(true)} className="min-h-8 px-3 text-xs font-semibold text-slate-600 underline underline-offset-4">{en ? 'Analytics settings' : 'Statisztikai beállítások'}</button>
  </div>
  return <aside aria-label={en ? 'Optional analytics' : 'Opcionális látogatottságmérés'} className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-xl sm:p-5">
    <p className="text-sm font-bold">{en ? 'Help us improve the site?' : 'Segítesz jobbá tenni az oldalt?'}</p>
    <p className="mt-1 text-xs leading-relaxed text-slate-600">{en ? 'Optional analytics measures which pages visitors use and how long they are active. You can use the site either way.' : 'Az opcionális mérés megmutatja, melyik oldalakat használják a látogatók és mennyi ideig aktívak. Az oldal döntéstől függetlenül használható.'} <Link to="/aszf#statisztika" className="font-semibold underline">{en ? 'Details' : 'Részletek'}</Link></p>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => choose('deny')} className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-50">{en ? 'No thanks' : 'Nem kérem'}</button>
      <button type="button" onClick={() => choose('allow')} className="min-h-10 rounded-xl border border-slate-300 px-4 text-sm font-semibold hover:bg-slate-50">{en ? 'Allow analytics' : 'Mérés engedélyezése'}</button>
      {settings && <button type="button" className="min-h-10 px-2 text-sm underline" onClick={() => setSettings(false)}>{en ? 'Close' : 'Bezárás'}</button>}
    </div>
  </aside>
}
