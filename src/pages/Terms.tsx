import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLanguage } from '@/lib/i18n'

export default function Terms() {
  const { language } = useLanguage()
  const en = language === 'en'
  const [weeklySafariEnabled, setWeeklySafariEnabled] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/booking?action=weekly-safari-status', { signal: controller.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(result => { if (!controller.signal.aborted) setWeeklySafariEnabled(result?.enabled === true) })
      .catch(() => {})
    return () => controller.abort()
  }, [])
  return <main className="min-h-screen bg-slate-50 px-4 pb-16 pt-24 sm:px-6">
    <article className="mx-auto max-w-4xl rounded-3xl border bg-white p-6 shadow-sm sm:p-10">
      <Link to="/ajanlatok" className="mb-7 inline-flex items-center gap-2 text-sm font-bold text-sky-700"><ArrowLeft size={17} />{en ? 'Back to offers' : 'Vissza az ajánlatokhoz'}</Link>
      <h1 className="text-3xl font-black text-slate-900 sm:text-4xl">{en ? 'Terms and Conditions' : 'Általános Szerződési Feltételek'}</h1>
      <section id="kartyas-foglalas" className="mt-7 scroll-mt-24 space-y-3 rounded-2xl border border-sky-100 bg-sky-50 p-5 text-sm leading-7 text-slate-700">
        <h2 className="text-lg font-black text-slate-900">{en ? 'Card bookings for excursions on specific dates' : 'Dátumra szóló, kártyával fizetett programfoglalások'}</h2>
        <p>{en ? 'Guests cannot cancel a confirmed booking. Failure to attend does not entitle the guest to a refund.' : 'A vendég kérésére a visszaigazolt foglalás nem mondható le, és a meg nem jelenés nem jogosít visszatérítésre.'}</p>
        <p>{en ? 'You can request another scheduled date for the same excursion at least 24 hours before that excursion’s departure, Egypt local time. For bookings with multiple excursions, contact us on WhatsApp with your booking reference and the excursion you want to move.' : 'Az érintett program indulása előtt legalább 24 órával, egyiptomi helyi idő szerint kérheted az átfoglalást ugyanannak a programnak egy másik meghirdetett indulására. Ha több programot foglaltál, írd meg WhatsAppon a foglalási számod és a módosítandó programot.'}</p>
        <p>{en ? 'This rule does not limit any mandatory consumer rights or claims if the organiser cancels the excursion.' : 'Ez a szabály nem korlátozza a jogszabályon alapuló fogyasztói jogokat és a szolgáltató által lemondott program miatti igényeket.'}</p>
      </section>
      <section id="ajandek-super-safari" className="mt-5 scroll-mt-24 space-y-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-5 text-sm leading-7 text-slate-700">
        <h2 className="text-lg font-black text-slate-900">{en?'Free Super Safari offer':'Ajándék Super Safari akció'}</h2>
        <p>{en?'One Super Safari admission is free for each guest booking at least three other, different paid excursions in the same booking. Add Super Safari as a separate excursion and select its date. Online, the discount is calculated from the shared number of paying guests in each fare category. A free guest fare or another departure of the same excursion does not count towards the three required excursions.':'Ugyanabban a foglalásban vendégenként egy Super Safari-részvétel jár ajándékba, ha az adott vendég legalább három másik, különböző fizetős programra foglal. A Super Safarit külön programként, dátummal kell hozzáadni. Online a kedvezményt a közös fizető létszám alapján, korcsoportonként számítjuk. Az ingyenes részvétel és ugyanannak a programnak egy másik indulása nem számít bele a három szükséges programba.'}</p>
        <p>{en?'The discount covers Super Safari admission, not any applicable hotel transfer surcharge. The airport transfer offer and eligible coupons keep their own conditions.':'A kedvezmény a Super Safari részvételi díjára vonatkozik, az esetleges szállodai transzferfelárra nem. A reptéri transzferajánlat és a felhasználható kuponok feltételei változatlanok.'}</p>
      </section>
      {weeklySafariEnabled && <section id="heti-ajandek-super-safari" className="mt-5 scroll-mt-24 space-y-3 rounded-2xl border border-amber-100 bg-amber-50 p-5 text-sm leading-7 text-slate-700">
        <h2 className="text-lg font-black text-slate-900">{en ? 'Weekly free Super Safari offer' : 'Heti ajándék Super Safari'}</h2>
        <p>{en ? 'One free place is available each week for guests already staying in Hurghada or the surrounding area. Booking is available on our website on Thursdays from 14:00 until 14:20, Egypt local time, exclusively for the next day’s Friday Super Safari. The offer cannot be used for any other date. The place goes to the first guest whose booking is successfully completed. No other excursion booking or photo upload is required.' : 'Hetente egy ingyenes hely foglalható azoknak, akik már Hurghadában vagy a környékén nyaralnak. Foglalni a weboldalon lehet csütörtökön 14:00-tól 14:20-ig, egyiptomi helyi idő szerint, kizárólag a másnapi, pénteki Super Safarira. Más dátumra az ajánlat nem használható fel. A hely azé, aki elsőként sikeresen véglegesíti a foglalását. Nem feltétel másik program foglalása vagy fénykép feltöltése.'}</p>
        <p>{en ? 'Any surcharge for transfers from hotels outside Hurghada is payable in cash on the day. We show the fee before booking when the hotel’s zone is known; otherwise we confirm any applicable fee in advance.' : 'Hurghadán kívüli szállodáknál a transzferdíj a program napján, a helyszínen készpénzben fizetendő. Ha a szálloda zónája ismert, a díjat foglalás előtt feltüntetjük, egyébként az esetleges díjat előre egyeztetjük.'}</p>
        <p>{en ? 'This offer is valid until withdrawn. Withdrawal applies only to future booking windows and does not affect bookings already confirmed.' : 'Az ajánlat visszavonásig érvényes. A visszavonás csak a jövőbeli foglalási időszakokat érinti, a már visszaigazolt foglalásokat nem.'}</p>
      </section>}
      <section id="statisztika" className="mt-8 scroll-mt-24 space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm leading-relaxed text-slate-700">
        <h2 className="text-lg font-black text-slate-900">{en ? 'Aggregated site traffic' : 'Összesített weboldalforgalom'}</h2>
        <p>{en ? 'To improve the site, we count public page loads on the server in daily groups by page, approximate country, device category and source. This count does not use cookies, browser storage or visitor identifiers. It does not store IP addresses, full referral links, or booking and contact details. The daily totals are kept for 90 days.' : 'Az oldal javítása érdekében a nyilvános oldalbetöltéseket a szerveren nap, oldal, becsült ország, eszköztípus és forrás szerint összesítjük. Ehhez nem használunk sütit, böngészőtárhelyet vagy látogatói azonosítót. A számlálás nem tárol IP-címet, teljes hivatkozó címet, foglalási vagy kapcsolattartási adatot. A napi összesítéseket 90 napig őrizzük meg.'}</p>
        <p>{en ? 'For questions, use the contact page.' : 'A statisztikával kapcsolatos kérdéseket a Kapcsolat oldalon jelezheted.'} <Link className="font-semibold underline" to="/kapcsolat">{en ? 'Contact' : 'Kapcsolat'}</Link></p>
      </section>
    </article>
  </main>
}
