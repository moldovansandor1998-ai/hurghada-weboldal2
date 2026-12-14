import {useEffect,useState,type FormEvent} from 'react';

type Status = {enabled:boolean;phase:string;termsVersion:string;cancellationTerms:string;dateKey:string;closesAt:number;serverNow:number};
const field = 'mt-1 w-full rounded-lg border border-stone-300 px-3 py-2';
const button = 'rounded-lg bg-amber-400 px-5 py-3 font-bold text-stone-950 disabled:opacity-50';

export default function WeeklySafariPage() {
  const [status,setStatus]=useState<Status|null>(null);
  const [quote,setQuote]=useState<{totalCents:number}|null>(null);
  const [hotel,setHotel]=useState('');
  const [local,setLocal]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [code,setCode]=useState('');
  const [credentials]=useState(()=>({
    idempotencyKey:crypto.randomUUID(),
    statusToken:Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
  }));
  useEffect(()=>{
    let active=true;
    const hydrate=async()=>{
      const r=await fetch('/api/booking?action=weekly-safari-status',{cache:'no-store'});
      if(r.ok&&active)setStatus(await r.json());
    };
    void hydrate().catch(()=>{});
    const timer=setInterval(()=>void hydrate().catch(()=>{}),2500);
    return ()=>{active=false;clearInterval(timer);};
  },[]);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if (!status?.enabled || busy || !local) return;
    const d = new FormData(e.currentTarget);
    const action = quote ? 'weekly-safari-claim' : 'weekly-safari-quote';
    setBusy(true);
    setMessage('');
    try {
      const r=await fetch('/api/booking?action='+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        ...credentials,hotelName:hotel,locallyStaying:local,expectedTotalCents:quote?.totalCents,
        termsVersion:status.termsVersion,termsAccepted:d.get('terms')==='on',
        customer:{name:d.get('name'),email:d.get('email'),phone:d.get('phone'),hotel,room:d.get('room')??'',roomPending:d.get('later')==='on'}
      })});
      const j=await r.json();
      if(!r.ok)throw Error(j.error??'A foglalás most nem elérhető.');
      if(j.bookingCode) setCode(j.bookingCode); else if(Number.isInteger(j.totalCents))setQuote(j);else throw Error('A foglalás most nem elérhető.');
    } catch(error) {setMessage(error instanceof Error?error.message:'A foglalás most nem elérhető.');}
    finally {setBusy(false);}
  }
  return <main className="mx-auto max-w-lg px-4 pb-16 pt-28">
    <h1 className="mb-3 text-3xl font-black">Heti ajándék Super Safari</h1>
    <p className="mb-4 text-sm">Az ajándékhelyhez nem kell másik programot foglalnod.</p>
    {code ? <><p className="text-lg font-bold">Sikeres foglalás: {code}</p><p>A pontos felvételi időt a program előtti este küldjük.</p><p className="mt-3">A túra után, ha szeretnéd, feltölthetsz egy képet a <a className="underline" href="/vendegeink-fotoi">Vendégeink fotói</a> oldalon. Ez nem feltétele az ajándékprogramnak.</p></>
    : status?.phase!=='open' ? <p>{status?.phase==='sold_out'?'A heti hely elkelt.':'A heti foglalás most zárva van.'}</p>
    : <form className="space-y-4" onSubmit={submit}>
       <p className="font-bold">Most foglalható • {status.dateKey} 14:00, hurghadai idő</p>
       <label className="block">Szálloda neve<input required className={field} value={hotel} onChange={e=>{setHotel(e.target.value);setQuote(null);}} maxLength={200}/></label>
       <label className="block"><input type="checkbox" checked={local} onChange={e=>setLocal(e.target.checked)}/> Már Hurghadában vagy a környékén nyaralok.</label>
       {quote && (quote.totalCents > 0
          ? <p className="font-semibold">Szállodai transzfer: {new Intl.NumberFormat('hu-HU',{style:'currency',currency:'EUR'}).format(quote.totalCents/100)}. Az online kártyás fizetés még nem elérhető.</p>
          : <><p className="font-semibold">Fizetendő: 0 EUR. Nem kérünk kártyaadatot.</p>
            <label className="block">Foglalási név<input className={field} name="name" required maxLength={150}/></label>
            <label className="block">E-mail<input className={field} name="email" type="email" required maxLength={254}/></label>
            <label className="block">WhatsApp-szám<input className={field} name="phone" type="tel" required maxLength={40}/></label>
            <label className="block">Szobaszám<input className={field} name="room" maxLength={30}/></label>
            <label className="block"><input type="checkbox" name="later"/> A szobaszámot később adom meg.</label>
            <p>{status.cancellationTerms}</p>
            <label className="block"><input type="checkbox" name="terms" required/> Elfogadom a <a className="underline" href="/aszf#heti-ajandek-super-safari" target="_blank" rel="noreferrer">foglalási feltételeket</a>.</label></>)}
       {message && <p role="alert" className="font-semibold text-red-800">{message}</p>}
       {(quote?.totalCents??0)===0 && <button type="submit" className={button} disabled={busy||!local}>{busy?'Ellenőrzés…':quote?'Lefoglalom ingyen':'Transzferdíj ellenőrzése'}</button>}
     </form>}
  </main>;
}
