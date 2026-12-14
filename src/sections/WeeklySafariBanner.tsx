import {useEffect, useState} from 'react';

type Status = {
  phase: 'upcoming' | 'open' | 'closed' | 'sold_out';
  opensAt: number;
  closesAt: number;
  nextOpensAt: number;
  serverNow: number;
  enabled: boolean;
};

export default function WeeklySafariBanner() {
  const [status, setStatus] = useState<Status | null>(null);
  const [clock, setClock] = useState(Date.now);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const start = Date.now();
        const res = await fetch('/api/booking?action=weekly-safari-status', {
          cache: 'no-store', signal: controller.signal,
        });
        if (!res.ok) throw new Error();
        const data: Status = await res.json();
        if (controller.signal.aborted) return;
        setOffset(data.serverNow - (start + Date.now()) / 2);
        setStatus(data.enabled ? data : null);
      } catch {
        if (!controller.signal.aborted) setStatus(null);
      } finally { pending = false; }
    };
    void refresh();
    const timer = window.setInterval(() => {
      setClock(Date.now());
    }, 1000);
    const poller = window.setInterval(() => void refresh(), 3000);
    return () => {
      controller.abort();
      clearInterval(timer);
      clearInterval(poller);
    };
  }, []);
  if (!status) return null;

  const now = clock + offset;
  const active = status.phase === 'open' && now >= status.opensAt && now < status.closesAt;
  const upcoming = now < status.opensAt;
  const remaining = Math.max(0, Math.ceil(((active ? status.closesAt : upcoming ? status.opensAt : status.nextOpensAt) - now) / 1000));
  const state = status.phase === 'sold_out' ? 'A heti hely elkelt.' : active
    ? 'Most foglalható' : upcoming ? 'Következő nyitásig' : now >= status.closesAt
      ? 'A foglalás lezárult.' : 'A nyitás ellenőrzése…';
  const pieces = [
    [Math.floor(remaining / 86400), 'nap'], [Math.floor(remaining / 3600) % 24, 'óra'],
    [Math.floor(remaining / 60) % 60, 'perc'], [remaining % 60, 'mp'],
  ] as const;
  return (
    <section id="ingyen-super-safari" className="scroll-mt-28 bg-[#2b1409] px-4 py-10 text-center text-[#fff4dc]">
      <div className="mx-auto max-w-4xl rounded-3xl border border-amber-500/40 bg-gradient-to-b from-[#512510] to-[#281108] px-3 py-8 shadow-xl sm:px-10">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">Hetente 1 hely • A leggyorsabbé</p>
        <h2 className="my-3 text-3xl font-black uppercase sm:text-6xl">Ingyen Super Safari</h2>
        <p className={active || status.phase === "sold_out" ? "min-h-6 text-2xl font-black uppercase text-amber-200" : "min-h-6 font-bold text-amber-200"} aria-live="polite">{state}</p>
        <div className="mx-auto my-4 grid max-w-sm grid-cols-4 gap-2" aria-label="Visszaszámlálás">
          {pieces.map(([value, label]) => (
            <div key={label} className="rounded-xl border border-amber-100/15 bg-black/25 px-1 py-2">
              <div className="text-2xl font-bold tabular-nums sm:text-4xl">{String(value).padStart(2, '0')}</div>
              <div className="text-xs text-amber-200">{label}</div>
            </div>
          ))}
        </div>
        {active && <a className="inline-block rounded-xl bg-amber-300 px-6 py-3 font-bold text-[#281108]" href="/foglalas/heti-super-safari">Lefoglalom ingyen</a>}
        <p className="mt-4 text-sm font-semibold">Foglalás csütörtökön 14:00–14:20 között, hurghadai idő szerint. Az ajánlat kizárólag a másnapi, pénteki Super Safarira érvényes.</p>
        <p className="mt-2 text-xs text-amber-200">Hurghadán kívüli szállodáknál a transzferdíj helyben, készpénzben fizetendő.</p>
        <a href="/program/super-safari" className="mt-4 inline-block text-sm font-semibold text-amber-100 underline underline-offset-4 hover:text-white">Mit tartalmaz a program?</a>
      </div>
    </section>
  );
}
