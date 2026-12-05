import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, BarChart3, Clock, Eye, Globe2, Link2, MessageCircle, MonitorSmartphone, RefreshCw, Users } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '@/lib/supabase'
import { programs } from '@/data/programs'
import { blogPosts } from '@/data/blog'

type Row = { label: string; count: number }
type Key = 'pages' | 'countries' | 'sources' | 'devices'
type Result = {
  views: number; visits: number; measuredVisits: number; avgSeconds: number | null
  whatsappVisits: number; firstRecorded: string | null
  trend: { day: string; views: number; visits: number }[]
  breakdowns: Partial<Record<Key, Row[]>>
}
const hu = new Intl.NumberFormat('hu-HU')
const regions = new Intl.DisplayNames(['hu'], { type: 'region' })
const totalTime = (seconds: number) => seconds < 60 ? `${seconds} mp` : `${Math.floor(seconds / 60)} p ${seconds % 60} mp`
const date = (day: string) => new Intl.DateTimeFormat('hu-HU', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
const routes: Record<string, string> = {
  '/': 'Főoldal', '/programok': 'Programok', '/kapcsolat': 'Kapcsolat', '/blog': 'Blog',
  '/ajanlatok': 'Ajánlatok', '/fontos-informaciok': 'Fontos információk',
  '/vendegeink-fotoi': 'Vendégeink fotói', '/aszf': 'ÁSZF',
  ...Object.fromEntries(programs.map(p => [`/program/${p.id}`, p.name])),
  ...Object.fromEntries(blogPosts.map(p => [`/blog/${p.slug}`, p.title])),
}
const deviceLabels: Record<string, string> = { mobile: 'Telefon', tablet: 'Táblagép', desktop: 'Számítógép', unknown: 'Ismeretlen' }

function Breakdown({ title, rows, type, total, icon: Icon }: {
  title: string; rows?: Row[]; type: Key; total: number; icon: typeof Globe2
}) {
  const label = (item: string) => type === 'countries'
    ? item === 'ZZ' ? 'Ismeretlen' : /^[A-Z]{2}$/.test(item) ? regions.of(item) ?? item : 'Ismeretlen'
    : type === 'devices' ? deviceLabels[item] ?? 'Ismeretlen'
    : type === 'pages' ? routes[item] ?? item : item
  return <section className="min-w-0 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
    <h2 className="flex items-center gap-2 text-base font-black text-slate-900"><Icon size={18} className="text-sky-700" />{title}</h2>
    {rows?.length ? <ul className="mt-4 space-y-3.5">{rows.map(row => {
      const pct = total ? 100 * row.count / total : 0
      return <li key={row.label}>
        <div className="flex items-start justify-between gap-3 text-sm">
          <span className="break-words font-medium text-slate-700">{label(row.label)}</span>
          <span className="shrink-0 font-semibold tabular-nums text-slate-900">{hu.format(row.count)} <small className="font-normal text-slate-500">({pct.toLocaleString('hu-HU', { maximumFractionDigits: 1 })}%)</small></span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-sky-50" aria-hidden="true"><div className="h-full rounded-full bg-sky-500" style={{ width: `${pct}%` }} /></div>
      </li>
    })}</ul> : <p className="mt-3 text-sm text-slate-500">Még nincs mért adat.</p>}
  </section>
}

export default function AnalyticsAdmin() {
  const [days, setDays] = useState(30)
  const [refresh, setRefresh] = useState(0)
  const [data, setData] = useState<Result | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [authError, setAuthError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const load = async () => {
      setLoading(true); setError(''); setAuthError(false); setData(null)
      try {
        const { data: auth } = await supabase.auth.getSession()
        if (controller.signal.aborted) return
        if (!auth.session?.access_token) {
          setAuthError(true); throw Error('A statisztikához jelentkezz be az adminfiókoddal.')
        }
        const response = await fetch(`/api/booking-admin?action=site-analytics&days=${days}`, {
          signal: controller.signal, cache: 'no-store', headers: { Authorization: `Bearer ${auth.session.access_token}` },
        })
        const result = await response.json().catch(() => ({}))
        if (!response.ok || !Array.isArray(result.trend)) {
          if (response.status === 401 || response.status === 403) setAuthError(true)
          throw Error(result.error || 'A látogatottsági adatok most nem érhetők el.')
        }
        if (!controller.signal.aborted) setData(result)
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Az adatok nem tölthetők be.')
      } finally { if (!controller.signal.aborted) setLoading(false) }
    }
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [days, refresh])

  return <main className="min-h-screen bg-slate-50 px-4 pb-14 pt-24 text-slate-900 sm:px-6">
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="overflow-hidden rounded-3xl bg-slate-950 p-5 text-white sm:p-8">
        <Link to="/admin" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-sky-200 hover:text-white"><ArrowLeft size={17} /> Admin</Link>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
          <div><p className="text-xs font-bold uppercase tracking-widest text-sky-300">HurghadaProgramok</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">Látogatottság</h1>
          <p className="mt-2 text-sm text-slate-300">Weboldalforgalom és érdeklődés egy helyen.</p></div>
          <div className="flex flex-wrap gap-2">
            <div className="flex rounded-xl bg-slate-800 p-1" role="group" aria-label="Időszak">
              {[7, 30, 90].map(value => <button type="button" key={value} onClick={() => setDays(value)} aria-pressed={days === value} className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${days === value ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'}`}>{value} nap</button>)}
            </div>
            <button type="button" aria-label="Frissítés" title="Frissítés" onClick={() => setRefresh(value => value + 1)} className="grid min-h-11 min-w-11 place-content-center rounded-xl border border-slate-700 hover:bg-slate-800"><RefreshCw size={18} className={loading ? 'animate-spin' : ''} /></button>
          </div>
        </div>
      </header>
      {loading && <p className="rounded-3xl border bg-white p-6 text-sm text-slate-600" role="status">Statisztikák betöltése…</p>}
      {error && <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950" role="alert">{error} {authError && <Link className="font-bold underline" to="/admin">Bejelentkezés az adminba</Link>}</div>}
      {data && <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { title: 'Mért látogatások', value: hu.format(data.visits), icon: Users },
            { title: 'Oldalmegtekintések', value: hu.format(data.views), icon: Eye },
            { title: 'Átlagos aktív idő', value: data.avgSeconds === null ? '–' : totalTime(data.avgSeconds), icon: Clock },
            { title: 'WhatsApp-érdeklődés', value: hu.format(data.whatsappVisits), icon: MessageCircle },
          ].map(({ title, value, icon: Icon }) => <div key={title} className="rounded-2xl border bg-white p-3.5 sm:rounded-3xl sm:p-5"><Icon size={19} className="text-sky-700" /><p className="mt-2 text-xs font-semibold text-slate-600 sm:text-sm">{title}</p><p className="mt-1 text-2xl font-black tabular-nums sm:text-3xl">{value}</p></div>)}
        </div>
        <section className="rounded-3xl border bg-white p-4 sm:p-6">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-black"><BarChart3 size={19} className="text-sky-700" /> Napi forgalom</h2>
          {data.views ? <div className="h-52 min-w-0 sm:h-64" aria-label="A napi mért látogatások és oldalmegtekintések grafikonja">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.trend} margin={{ left: 0, right: 14, top: 8 }}>
                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="day" tickFormatter={date} minTickGap={28} tick={{ fontSize: 11 }} tickLine={false} />
                <YAxis allowDecimals={false} width={36} tick={{ fontSize: 11 }} tickLine={false} />
                <Tooltip labelFormatter={date} />
                <Area type="linear" dataKey="views" name="Oldalmegtekintések" stroke="#0ea5e9" fill="#e0f2fe" strokeWidth={2} />
                <Area type="linear" dataKey="visits" name="Mért látogatások" stroke="#0f766e" fill="transparent" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div> : <p className="py-8 text-center text-sm text-slate-500">Erre az időszakra még nincs adat. A mérés nem visszamenőleges.</p>}
        </section>
        <div className="grid gap-4 md:grid-cols-2">
          <Breakdown title="Melyik országból?" icon={Globe2} type="countries" rows={data.breakdowns.countries} total={data.visits} />
          <Breakdown title="Honnan érkeztek?" icon={Link2} type="sources" rows={data.breakdowns.sources} total={data.visits} />
          <Breakdown title="Legnézettebb oldalak" icon={Eye} type="pages" rows={data.breakdowns.pages} total={data.views} />
          <Breakdown title="Milyen eszközről?" icon={MonitorSmartphone} type="devices" rows={data.breakdowns.devices} total={data.visits} />
        </div>
        <p className="px-2 text-xs leading-relaxed text-slate-600">
          Csak a mérést engedélyező látogatások szerepelnek, magyar idő szerint. Egy látogatás több oldalmegtekintést tartalmazhat, és egy ember többször is visszatérhet. Az átlagos aktív idő {hu.format(data.measuredVisits)} mérhető látogatáson alapul; a háttérben hagyott lap nem számít. A WhatsApp-szám a kattintással járó látogatásokat mutatja, nem az elküldött üzeneteket.
          {data.firstRecorded && ` Az első elérhető adat: ${new Intl.DateTimeFormat('hu-HU', { timeZone: 'Europe/Budapest', dateStyle: 'medium' }).format(new Date(data.firstRecorded))}.`}
        </p>
      </>}
    </div>
  </main>
}
