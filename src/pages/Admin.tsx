import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { BarChart3, CreditCard, Download, KeyRound, Loader2, LogIn, LogOut, Mail, RefreshCw, Search, Send, Upload, Users } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import AccountingAdmin from '@/pages/AccountingAdmin'
import GuestPhotoAdmin from '@/pages/GuestPhotoAdmin'

type Subscriber = {
  email: string
  status: 'active' | 'unsubscribed'
  source: string
  consent_at: string
  unsubscribed_at: string | null
  created_at: string
  last_campaign_at: string | null
  full_name?: string | null
  phone?: string | null
  sms_consent?: boolean
}

const campaignEndpoint = '/api/send-newsletter'
const adminEmail = 'moldovansandor1998@gmail.com'

const normalizeSmsPhone = (raw: string) => {
  let d = String(raw || '').replace(/[^0-9]/g, '')
  if (d.startsWith('06')) d = '36' + d.slice(2)
  else if (d.length === 9 && /^(20|30|31|50|70)/.test(d)) d = '36' + d
  return d
}

const extractEmails = (text: string) => [...new Set(
  (text.match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/gi) ?? [])
    .map((email) => email.trim().toLowerCase().replace(/[.)]+$/, ''))
    .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)),
)]

export default function Admin() {
  const [sessionReady, setSessionReady] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [loginEmail, setLoginEmail] = useState(adminEmail)
  const [loginPassword, setLoginPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [subscribers, setSubscribers] = useState<Subscriber[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [subject, setSubject] = useState('Új hurghadai programok és ajánlatok')
  const [message, setMessage] = useState('Szia!\n\nÚj élményekkel és hasznos információkkal frissült a Hurghada Programok oldala. Nézd meg az aktuális kirándulásokat, válaszd ki a kedvencedet, és érdeklődj egyszerűen WhatsAppon!\n\nSzeretettel várunk Hurghadában! ☀️')
  const [testEmail, setTestEmail] = useState('')
  const [sending, setSending] = useState<'test' | 'broadcast' | 'selected' | null>(null)
  const [sendProgress, setSendProgress] = useState({ sent: 0, total: 0 })
  const [notice, setNotice] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newPasswordAgain, setNewPasswordAgain] = useState('')
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importConsent, setImportConsent] = useState(false)
  const [importPreview, setImportPreview] = useState<string[]>([])
  const [importText, setImportText] = useState('')
  const [importFileName, setImportFileName] = useState('')
  const [adminView, setAdminView] = useState<'accounting' | 'newsletter' | 'photos'>('accounting')
  const [smsText,setSmsText]=useState('Koszonjuk, hogy korabban velunk kirandult! Varjuk ujra Hurghadaban! Tolts fel legalabb 5 sajat elmenyfotot a Hurghada Programok weboldalon a Vendegfotok menupontban, es jovahagyas utan 10 EUR kupont kapsz. A kupon 1 evig ervenyes, es csaladtagnak vagy ismerosnek is atadhatod.')
  const [testPhone,setTestPhone]=useState('')
  const [smsSending,setSmsSending]=useState(false)
  const [smsDiag,setSmsDiag]=useState<Record<string,number>>({})
  const [smsDiagLoading,setSmsDiagLoading]=useState(false)
  const [lastSms,setLastSms]=useState<{id:string;status:string}|null>(null)
  const [bookingPhones,setBookingPhones]=useState<string[]>([])
  const [campaignSentPhones,setCampaignSentPhones]=useState<string[]>([])

  const checkAdmin = useCallback(async () => {
    // A böngészőben korábbról megmaradhatott egy másik projekt munkamenete.
    // A getUser hálózaton, a Hurghada saját Auth szerverén ellenőrzi a tokent.
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) {
      setIsAdmin(false)
      setSessionReady(true)
      return
    }

    const { data: userData, error: userError } = await supabase.auth.getUser()
    const validAdmin = !userError && userData.user?.app_metadata?.is_admin === true
    if (!validAdmin) {
      await supabase.auth.signOut({ scope: 'local' })
      setIsAdmin(false)
      setNotice('A korábbi, másik oldalhoz tartozó munkamenetet töröltük. Jelentkezz be a Hurghada adminfiókkal.')
    } else {
      setIsAdmin(true)
    }
    setSessionReady(true)
  }, [])

  useEffect(() => {
    void checkAdmin()
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) setIsAdmin(false)
      else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        setIsAdmin(session.user.app_metadata?.is_admin === true)
      }
      setSessionReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [checkAdmin])

  const load = useCallback(async () => {
    if (!isAdmin) return
    setLoading(true)
    const { data, error } = await supabase
      .from('newsletter_subscribers')
      .select('email,status,source,consent_at,unsubscribed_at,created_at,last_campaign_at,full_name,phone,sms_consent')
      .order('created_at', { ascending: false })
      .limit(10000)
    setLoading(false)
    if (error) {
      setNotice('A feliratkozók betöltése nem sikerült.')
      return
    }
    setSubscribers((data ?? []) as Subscriber[])
    const bookingResult = await supabase.from('excursion_bookings').select('phone').limit(10000)
    const normalizedPhones = (bookingResult.data ?? []).map((row) => normalizeSmsPhone(String(row.phone ?? ''))).filter((p) => p.length >= 10)
    setBookingPhones(Array.from(new Set(normalizedPhones)).map((p) => '+' + p))
    const {data:sentRows}=await supabase.from('sms_messages').select('recipient,message').like('message','Koszonjuk, hogy korabban velunk kirandult!%').limit(10000)
    const sentPhones=Array.from(new Set((sentRows??[]).map(r=>normalizeSmsPhone(String(r.recipient??''))).filter(Boolean)))
    setCampaignSentPhones(sentPhones)
  }, [isAdmin])

  useEffect(() => { void load() }, [load])

  const login = async (event: FormEvent) => {
    event.preventDefault()
    setLoginError('')
    if (loginEmail.trim().toLowerCase() !== adminEmail) {
      setLoginError('Ezen az oldalon csak a megadott adminfiókkal lehet belépni.')
      return
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: adminEmail,
      password: loginPassword,
    })
    if (error) setLoginError('Hibás e-mail-cím vagy jelszó.')
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return term ? subscribers.filter((item) => item.email.includes(term)) : subscribers
  }, [search, subscribers])

  const activeCount = subscribers.filter((item) => item.status === 'active').length
  const unsubscribedCount = subscribers.length - activeCount
  const visibleActive = filtered.filter((item) => item.status === 'active')

  const toggleAll = () => {
    const visibleEmails = visibleActive.map((item) => item.email)
    const allSelected = visibleEmails.length > 0 && visibleEmails.every((email) => selected.has(email))
    setSelected((current) => {
      const next = new Set(current)
      visibleEmails.forEach((email) => allSelected ? next.delete(email) : next.add(email))
      return next
    })
  }

  const changeStatus = async (email: string, status: Subscriber['status']) => {
    const { error } = await supabase
      .from('newsletter_subscribers')
      .update({
        status,
        unsubscribed_at: status === 'unsubscribed' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('email', email)
    if (error) setNotice('A módosítás nem sikerült.')
    else void load()
  }

  const sendCampaign = async (mode: 'test' | 'broadcast' | 'selected', overrideEmails?: string[]) => {
    setNotice('')
    if (!subject.trim() || !message.trim()) {
      setNotice('A tárgy és az üzenet kitöltése kötelező.')
      return
    }
    if (mode === 'test' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail.trim())) {
      setNotice('Adj meg egy érvényes tesztcímet.')
      return
    }
    const effectiveSelected = mode === 'selected' ? (overrideEmails ?? [...selected]) : []
    if (mode === 'selected' && effectiveSelected.length === 0) {
      setNotice('Előbb jelölj ki legalább egy aktív feliratkozót.')
      return
    }
    if (mode === 'broadcast' && !window.confirm(`Biztosan elküldöd ${activeCount} aktív feliratkozónak?`)) return
    if (mode === 'selected' && !window.confirm(`Biztosan elküldöd ${effectiveSelected.length} címzettnek?`)) return

    const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession()
    let session = refreshed.session ?? (await supabase.auth.getSession()).data.session
    if (refreshError || !session?.access_token) {
      await supabase.auth.signOut({ scope: 'local' })
      setIsAdmin(false)
      setNotice('Az admin munkamenet lejárt. Jelentkezz be újra a Hurghada adminfiókkal.')
      return
    }

    setSending(mode)
    const selectedEmails = effectiveSelected
    const batches = mode === 'selected'
      ? Array.from({ length: Math.ceil(selectedEmails.length / 100) }, (_, index) => selectedEmails.slice(index * 100, index * 100 + 100))
      : [[]]
    setSendProgress({ sent: 0, total: mode === 'selected' ? selectedEmails.length : mode === 'broadcast' ? activeCount : 1 })

    let totalSent = 0
    try {
      for (const emails of batches) {
        const controller = new AbortController()
        const timeout = window.setTimeout(() => controller.abort(), 55_000)
        const requestBody = JSON.stringify({
          mode,
          subject: subject.trim(),
          message: message.trim(),
          email: testEmail.trim().toLowerCase(),
          emails,
        })
        const sendRequest = (accessToken: string) => fetch(campaignEndpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: requestBody,
        })

        try {
          let response = await sendRequest(session.access_token)
          if (response.status === 401) {
            const renewed = await supabase.auth.refreshSession()
            if (renewed.error || !renewed.data.session?.access_token) {
              await supabase.auth.signOut()
              setIsAdmin(false)
              setNotice('A korábbi belépés lejárt. Jelentkezz be újra az adminfiókkal.')
              return
            }
            session = renewed.data.session
            response = await sendRequest(session.access_token)
          }

          const result = await response.json().catch(() => ({}))
          if (!response.ok) {
            setNotice(`${totalSent} e-mail sikeresen elment, majd a küldés megállt: ${result.error || 'ismeretlen hiba'}`)
            return
          }
          totalSent += Number(result.sent || 0)
          setSendProgress({ sent: totalSent, total: mode === 'selected' ? selectedEmails.length : totalSent })
          setNotice(`Küldés folyamatban: ${totalSent} / ${mode === 'selected' ? selectedEmails.length : totalSent} e-mail.`)
        } finally {
          window.clearTimeout(timeout)
        }
      }

      setNotice(`Sikeres küldés: ${totalSent} e-mail.`)
      void load()
    } catch (error) {
      setNotice(error instanceof DOMException && error.name === 'AbortError'
        ? `A küldés ${totalSent} cím után időtúllépés miatt megállt. Innen újraindítható.`
        : `A küldés ${totalSent} cím után kapcsolódási hiba miatt megállt.`)
    } finally {
      setSending(null)
    }
  }

  const sendSms = async (to:string) => { const {data:{session}}=await supabase.auth.getSession(); if(!session?.access_token){setNotice('Jelentkezz be újra.');return false} const r=await fetch('/api/send-sms',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({to,text:smsText.trim()})});const j=await r.json().catch(()=>({}));if(!r.ok||!j.ok){setNotice('SMS hiba: '+(j.error||JSON.stringify(j.result)||'ismeretlen hiba'));return false}if(j.message_id)setLastSms({id:String(j.message_id),status:'ACCEPTED'});setNotice('seven.io elfogadta az SMS-t. SMS ID: '+(j.message_id||'-'));return true }
  const checkSmsStatus=async()=>{if(!lastSms)return;const {data:{session}}=await supabase.auth.getSession();const r=await fetch('/api/sms-status?id='+encodeURIComponent(lastSms.id),{headers:{Authorization:'Bearer '+session?.access_token}});const j=await r.json();setLastSms(v=>v?{...v,status:j.status||'PENDING'}:v);setNotice('SMS kézbesítési állapot: '+(j.status||'PENDING')+(j.status_time?' · '+j.status_time:''))}
    const refreshSmsDiagnostics=async()=>{setSmsDiagLoading(true);const {data:{session}}=await supabase.auth.getSession();const r=await fetch('/api/sms-diagnostics',{method:'POST',headers:{Authorization:'Bearer '+session?.access_token,'Content-Type':'application/json'}});const j=await r.json().catch(()=>({}));setSmsDiagLoading(false);if(!r.ok){setNotice('SMS diagnosztika hiba: '+(j.error||'ismeretlen hiba'));return}setSmsDiag(j.summary||{});setNotice('SMS státuszok frissítve: '+j.checked+' üzenet. REJECTED: '+j.rejected)}
  const sendTestSms=async()=>{if(!testPhone.trim()||!smsText.trim())return setNotice('Adj meg telefonszámot és üzenetet.');setSmsSending(true);const ok=await sendSms(testPhone.trim());setSmsSending(false);if(ok)setNotice('Teszt SMS elküldve.')}
  const sendBookingSmsBroadcast=async()=>{const already=new Set(campaignSentPhones);const pending=bookingPhones.filter(phone=>!already.has(normalizeSmsPhone(phone)));const doneCount=bookingPhones.filter(phone=>already.has(normalizeSmsPhone(phone))).length;if(!pending.length){setNotice('Minden korábbi vendéghez már elindult ez a kampány.');return}if(!window.confirm('Folytatod a kampányt? Már elindítva: '+doneCount+' · Hátra: '+pending.length+'.'))return;setSmsSending(true);let sent=0;for(const phone of pending){if(await sendSms(phone)){sent++;already.add(normalizeSmsPhone(phone));setCampaignSentPhones(Array.from(already))}else break}setSmsSending(false);const finalDone=bookingPhones.filter(phone=>already.has(normalizeSmsPhone(phone))).length;setNotice('Kampány folytatva: '+sent+' új SMS. Összesen elindítva: '+finalDone+' / '+bookingPhones.length)}
  const sendSmsBroadcast=async()=>{const list=subscribers.filter(x=>x.status==='active'&&x.sms_consent&&x.phone);if(!list.length)return setNotice('Nincs SMS-re jogosult telefonszám.');if(!confirm(`Biztosan elküldöd ${list.length} telefonszámra?`))return;setSmsSending(true);let sent=0;for(const x of list){if(await sendSms(x.phone!))sent++;else break}setSmsSending(false);setNotice(`SMS küldés kész: ${sent} / ${list.length}`)}

  const changePassword = async (event: FormEvent) => {
    event.preventDefault()
    setNotice('')
    if (newPassword.length < 10) {
      setNotice('Az új jelszó legalább 10 karakter legyen.')
      return
    }
    if (newPassword !== newPasswordAgain) {
      setNotice('A két új jelszó nem egyezik.')
      return
    }
    setPasswordSaving(true)
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    setPasswordSaving(false)
    if (error) {
      setNotice('A jelszó módosítása nem sikerült.')
      return
    }
    setNewPassword('')
    setNewPasswordAgain('')
    setNotice('A jelszó sikeresen megváltozott.')
  }

  const updateImportText = (value: string) => {
    setImportText(value)
    const emails = extractEmails(value)
    setImportPreview(emails.slice(0, 10000))
    setImportConsent(false)
    if (emails.length > 10000) {
      setNotice(`A lista ${emails.length} egyedi címet tartalmaz. Egyszerre legfeljebb 10 000 küldhető.`)
    } else if (value.trim()) {
      setNotice(`${emails.length} érvényes, egyedi e-mail-cím van a listában.`)
    } else {
      setNotice('')
    }
  }

  const chooseImportFile = async (file: File | undefined) => {
    setNotice('')
    setImportPreview([])
    setImportText('')
    setImportFileName('')
    if (!file) return
    setImportFileName(file.name)
    if (!/\.(csv|txt)$/i.test(file.name)) {
      setNotice('Csak CSV vagy TXT fájl tölthető fel.')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setNotice('A fájl legfeljebb 10 MB lehet.')
      return
    }
    let fileText = ''
    try {
      fileText = await file.text()
    } catch {
      setNotice('A fájlt a böngésző nem tudta beolvasni. Töltsd le a telefonra, majd válaszd ki újra.')
      return
    }
    const emails = extractEmails(fileText)
    if (!emails.length) {
      setNotice('A fájlban nem található érvényes e-mail-cím.')
      return
    }
    if (emails.length > 10000) {
      setNotice(`A fájl ${emails.length} egyedi címet tartalmaz. Egyszerre legfeljebb 10 000 tölthető fel.`)
      return
    }
    setImportText(emails.join('\n'))
    setImportPreview(emails)
    setNotice(`${emails.length} egyedi, érvényes e-mail-címet találtam. A listát lent szerkesztheted.`)
  }

  const importEmails = async () => {
    if (!importPreview.length || !importConsent) {
      setNotice('A küldés előtt erősítsd meg, hogy a címzettek hozzájárultak.')
      return
    }
    setImporting(true)
    setSelected(new Set(importPreview))
    await sendCampaign('selected', importPreview)
    setImporting(false)
  }

  const exportCsv = () => {
    const rows = ['email,status,feliratkozas,utolso_kampany', ...subscribers.map((item) =>
      [item.email, item.status, item.consent_at, item.last_campaign_at ?? ''].join(','),
    )]
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'hurghada-feliratkozok.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  if (!sessionReady) return <div className="grid min-h-[60vh] place-items-center"><Loader2 className="animate-spin text-sky-600" /></div>

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-md px-4 py-20">
        <form onSubmit={login} className="rounded-3xl border bg-white p-7 shadow-xl">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-sky-100 text-sky-700"><LogIn /></div>
            <h1 className="text-2xl font-bold text-slate-900">Hurghada admin</h1>
            <p className="mt-2 text-sm text-slate-500">Jelentkezz be a Hurghada Programok adminfiókoddal.</p>
          </div>
          <input type="email" required readOnly value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="E-mail-cím" className="mb-3 min-h-12 w-full rounded-xl border bg-slate-50 px-4 text-slate-600" />
          <input type="password" required value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="Jelszó" className="mb-3 min-h-12 w-full rounded-xl border px-4" />
          {loginError && <p className="mb-3 text-sm text-red-600">{loginError}</p>}
          <button className="min-h-12 w-full rounded-xl bg-sky-600 font-bold text-white hover:bg-sky-700">Belépés</button>
        </form>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-bold text-slate-900">Hurghada admin</h1><p className="text-slate-500">Foglalások, elszámolás és hírlevél kezelése</p></div>
        <button onClick={() => supabase.auth.signOut()} className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm"><LogOut size={17} /> Kilépés</button>
      </div>

      <nav aria-label="Admin menü" className="mb-7 flex w-full flex-wrap items-center gap-1 rounded-2xl border bg-white p-1.5 shadow-sm sm:w-fit">
        <a href="/admin/foglalasok" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-50 px-4 text-sm font-bold text-emerald-900 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 sm:w-auto"><CreditCard size={18} /> Online foglalások</a>
        <a href="/admin/latogatottsag" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky-50 px-4 text-sm font-bold text-sky-900 ring-1 ring-inset ring-sky-200 hover:bg-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600 sm:w-auto"><BarChart3 size={18} /> Látogatottság</a>
        <button onClick={() => setAdminView('accounting')} className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition sm:flex-none ${adminView === 'accounting' ? 'bg-sky-600 text-white shadow' : 'text-slate-600 hover:bg-slate-50'}`}><BarChart3 size={18} /> Elszámolás</button>
        <button onClick={() => setAdminView('photos')} className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition sm:flex-none ${adminView === 'photos' ? 'bg-sky-600 text-white shadow' : 'text-slate-600 hover:bg-slate-50'}`}><Upload size={18} /> Vendégfotók</button>
        <button onClick={() => setAdminView('newsletter')} className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition sm:flex-none ${adminView === 'newsletter' ? 'bg-sky-600 text-white shadow' : 'text-slate-600 hover:bg-slate-50'}`}><Mail size={18} /> Hírlevél</button>
      </nav>

      {adminView === 'accounting' ? <AccountingAdmin /> : adminView === 'photos' ? <GuestPhotoAdmin /> : <>

      <div className="mb-7 grid gap-4 sm:grid-cols-3">
        <Stat icon={<Users />} label="Összes feliratkozó" value={subscribers.length} />
        <Stat icon={<Mail />} label="Aktív feliratkozó" value={activeCount} accent />
        <Stat icon={<LogOut />} label="Leiratkozott" value={unsubscribedCount} />
      </div>

      <section className="mb-8 rounded-3xl border bg-white p-5 shadow-sm sm:p-7">
        <div className="flex items-center gap-2"><KeyRound className="text-sky-600" /><h2 className="text-xl font-bold text-slate-900">Admin jelszó módosítása</h2></div>
        <form onSubmit={changePassword} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Új jelszó (legalább 10 karakter)" className="min-h-11 rounded-xl border px-4" />
          <input type="password" autoComplete="new-password" value={newPasswordAgain} onChange={(e) => setNewPasswordAgain(e.target.value)} placeholder="Új jelszó még egyszer" className="min-h-11 rounded-xl border px-4" />
          <button disabled={passwordSaving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-800 px-5 font-semibold text-white disabled:opacity-50">
            {passwordSaving ? <Loader2 className="animate-spin" size={18} /> : <KeyRound size={18} />} Mentés
          </button>
        </form>
      </section>

      <section className="mb-8 rounded-3xl border bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-bold text-slate-900">E-mail-kampány készítő</h2>
        <div className="mt-5 grid gap-4">
          <label className="text-sm font-semibold">Tárgy
            <input value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} className="mt-1 min-h-12 w-full rounded-xl border px-4 font-normal" />
          </label>
          <label className="text-sm font-semibold">Üzenet
            <textarea value={message} maxLength={6000} onChange={(e) => setMessage(e.target.value)} rows={8} className="mt-1 w-full rounded-xl border p-4 font-normal leading-relaxed" />
          </label>
          <div className="rounded-2xl border border-dashed border-sky-300 bg-sky-50 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-4 font-semibold text-sky-700 shadow-sm ring-1 ring-sky-200">
                <Upload size={18} /> CSV vagy TXT kiválasztása
                <input type="file" accept=".csv,.txt,text/csv,text/plain" className="hidden" onChange={(e) => void chooseImportFile(e.target.files?.[0])} />
              </label>
              <span className="text-sm text-slate-600">{importFileName ? `Kiválasztva: ${importFileName}` : 'Maximum 10 000 egyedi e-mail-cím fájlonként.'}</span>
            </div>
            <div className="mt-4">
              <label className="block text-sm font-semibold text-slate-800">
                Címzettek szerkesztése
                <span className="ml-2 font-normal text-sky-700">{importPreview.length} / 10 000 érvényes, egyedi cím</span>
                <textarea
                  value={importText}
                  onChange={(event) => updateImportText(event.target.value)}
                  rows={10}
                  spellCheck={false}
                  placeholder={'pelda@gmail.com\npelda2@gmail.com'}
                  className="mt-2 w-full rounded-xl border bg-white p-4 font-mono text-sm font-normal leading-6 text-slate-800"
                />
              </label>
              <p className="mt-2 text-xs text-slate-500">Egy sorba egy e-mail-cím kerüljön. Innen törölhetsz, illetve kézzel új címet is hozzáadhatsz.</p>
            </div>
            {importPreview.length > 0 && (
              <div className="mt-4">
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={importConsent} onChange={(e) => setImportConsent(e.target.checked)} className="mt-1" />
                  Megerősítem, hogy a feltöltött {importPreview.length} cím tulajdonosai hozzájárultak promóciós e-mailek fogadásához.
                </label>
                <button type="button" disabled={!importConsent || importing || sending !== null} onClick={importEmails} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-5 font-semibold text-white disabled:opacity-50">
                  {importing || sending === 'selected' ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />} {sending === 'selected' ? `Küldés ${sendProgress.sent} / ${sendProgress.total}` : `Küldés ${importPreview.length} címzettnek`}
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-col gap-3 lg:flex-row">
            <input type="email" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="Teszt e-mail-cím" className="min-h-11 flex-1 rounded-xl border px-4" />
            <button disabled={sending !== null} onClick={() => sendCampaign('test')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-5 font-semibold">
              {sending === 'test' ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />} Próba küldése
            </button>
            <button disabled={sending !== null || selected.size === 0} onClick={() => sendCampaign('selected')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 font-semibold text-white disabled:opacity-50">
              {sending === 'selected' ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />} {sending === 'selected' ? `Küldés ${sendProgress.sent} / ${sendProgress.total}` : `Kijelölteknek (${selected.size})`}
            </button>
            <button disabled={sending !== null || activeCount === 0} onClick={() => sendCampaign('broadcast')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 font-semibold text-white disabled:opacity-50">
              {sending === 'broadcast' ? <Loader2 className="animate-spin" size={18} /> : <Send size={18} />} Minden aktívnak ({activeCount})
            </button>
          </div>
          {notice && <p className="rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-800">{notice}</p>}
        </div>
      </section>

      <section className="mb-8 rounded-3xl border bg-white p-5 shadow-sm sm:p-7"><div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-bold">SMS-kampány</h2><p className="text-sm text-slate-500">seven.io · alapértelmezett számos feladó · csak SMS-hozzájárulással rendelkező aktív címzettek</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-700">{subscribers.filter(x=>x.status==='active'&&x.sms_consent&&x.phone).length} SMS címzett</span></div><textarea value={smsText} onChange={e=>setSmsText(e.target.value)} rows={4} maxLength={480} className="mt-4 w-full rounded-xl border p-4" /><div className="mt-2 text-xs text-slate-500">{smsText.length} karakter · kb. {Math.max(1,Math.ceil(smsText.length/160))} SMS-szegmens</div><div className="mt-4 rounded-2xl border bg-slate-50 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><b>SMS kézbesítési összesítő</b><div className="text-xs text-slate-500">seven.io státusz + elutasított számok hálózati diagnosztikája</div></div><button onClick={refreshSmsDiagnostics} disabled={smsDiagLoading} className="rounded-xl border bg-white px-4 py-2 text-sm font-bold">{smsDiagLoading?'Frissítés...':'Státuszok frissítése'}</button></div><div className="mt-3 flex flex-wrap gap-2">{Object.entries(smsDiag).map(([k,v])=><span key={k} className={`rounded-full px-3 py-1 text-xs font-bold ${k==='DELIVERED'?'bg-emerald-100 text-emerald-800':k==='REJECTED'||k==='FAILED'||k==='NOTDELIVERED'?'bg-red-100 text-red-800':'bg-sky-100 text-sky-800'}`}>{k}: {v}</span>)}</div></div><div className="mt-4 flex flex-col gap-2 sm:flex-row"><input value={testPhone} onChange={e=>setTestPhone(e.target.value)} placeholder="+36..." className="min-h-11 flex-1 rounded-xl border px-4"/><button disabled={smsSending} onClick={sendTestSms} className="rounded-xl border px-5 py-2 font-bold">Teszt SMS</button>{lastSms&&<button onClick={checkSmsStatus} className="rounded-xl bg-sky-50 px-5 py-2 font-bold text-sky-700">Állapot: {lastSms.status} · Frissítés</button>}<button disabled={smsSending||bookingPhones.length===0} onClick={sendBookingSmsBroadcast} className="rounded-xl bg-sky-600 px-5 py-2 font-bold text-white disabled:opacity-50">Folytatás · hátra: {bookingPhones.filter(phone=>!new Set(campaignSentPhones).has(normalizeSmsPhone(phone))).length}</button><button disabled={smsSending} onClick={sendSmsBroadcast} className="rounded-xl bg-emerald-600 px-5 py-2 font-bold text-white disabled:opacity-50">{smsSending?'Küldés...':'Küldés minden SMS címzettnek'}</button></div></section>

      <section className="rounded-3xl border bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-slate-900">Feliratkozók</h2>
          <div className="flex gap-2">
            <button onClick={exportCsv} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm"><Download size={16} /> CSV</button>
            <button onClick={load} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm"><RefreshCw size={16} /> Frissítés</button>
          </div>
        </div>
        <label className="relative mb-4 block">
          <Search size={18} className="absolute left-3 top-3 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Keresés e-mail-cím alapján" className="min-h-11 w-full rounded-xl border pl-10 pr-4" />
        </label>
        <div className="overflow-x-auto rounded-2xl border">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50"><tr>
              <th className="p-3"><input type="checkbox" onChange={toggleAll} checked={visibleActive.length > 0 && visibleActive.every((item) => selected.has(item.email))} /></th>
              <th className="p-3">E-mail-cím</th><th className="p-3">Állapot</th><th className="p-3">Feliratkozás</th><th className="p-3">Utolsó kampány</th><th className="p-3">Művelet</th>
            </tr></thead>
            <tbody>
              {filtered.map((item) => <tr key={item.email} className="border-t">
                <td className="p-3"><input type="checkbox" disabled={item.status !== 'active'} checked={selected.has(item.email)} onChange={() => setSelected((current) => { const next = new Set(current); if (next.has(item.email)) next.delete(item.email); else next.add(item.email); return next })} /></td>
                <td className="p-3 font-medium">{item.email}</td>
                <td className="p-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{item.status === 'active' ? 'Aktív' : 'Leiratkozott'}</span></td>
                <td className="p-3 text-slate-500">{new Date(item.consent_at).toLocaleString('hu-HU')}</td>
                <td className="p-3 text-slate-500">{item.last_campaign_at ? new Date(item.last_campaign_at).toLocaleString('hu-HU') : '–'}</td>
                <td className="p-3"><button onClick={() => changeStatus(item.email, item.status === 'active' ? 'unsubscribed' : 'active')} className="rounded-lg border px-3 py-1.5">{item.status === 'active' ? 'Leiratás' : 'Újraaktiválás'}</button></td>
              </tr>)}
              {!loading && filtered.length === 0 && <tr><td colSpan={6} className="p-10 text-center text-slate-500">Nincs megjeleníthető feliratkozó.</td></tr>}
              {loading && <tr><td colSpan={6} className="p-10 text-center"><Loader2 className="mx-auto animate-spin text-sky-600" /></td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      </>}
    </main>
  )
}

function Stat({ icon, label, value, accent = false }: { icon: React.ReactNode; label: string; value: number; accent?: boolean }) {
  return <div className={`rounded-2xl border p-5 shadow-sm ${accent ? 'border-sky-200 bg-sky-50' : 'bg-white'}`}><div className="flex items-center gap-3 text-slate-500">{icon}<span>{label}</span></div><div className="mt-2 text-3xl font-bold text-slate-900">{value}</div></div>
}
