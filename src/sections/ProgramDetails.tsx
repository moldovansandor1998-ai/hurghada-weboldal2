import { useEffect, useState } from 'react';
import { bookingRequest } from '@/lib/bookingClient';
import { Link } from 'react-router-dom';
import { ArrowLeft, MessageCircle, CreditCard, Ban, Clock, Calendar, Bus, AlertTriangle, Languages, Sparkles, Info } from 'lucide-react';
import type { Program } from '@/data/programs';
import { WHATSAPP_NUMBER, IMPORTANT_INFO, BOOKING_COPY } from '@/data/programs';
import { localizeProgram, useLanguage } from '@/lib/i18n';
import GuestPhotoStrip from '@/components/GuestPhotoStrip';

interface ProgramDetailsProps {
  program: Program | null;
}

export default function ProgramDetails({ program }: ProgramDetailsProps) {
  const { language } = useLanguage();
  const [cardSlugs,setCardSlugs]=useState<string[]>([]);
  const programId=program?.id;
  useEffect(() => {
    if (!programId) return;
    const controller=new AbortController();
    bookingRequest<{enabled:boolean;programs:{slug:string}[]}>('catalog',{signal:controller.signal})
      .then(data=>{if (!controller.signal.aborted) setCardSlugs(data.enabled ? data.programs.map(p=>p.slug) : [])})
      .catch(()=>{});
    return ()=>controller.abort();
  },[programId]);
  if (!program) return null;

  const shown = localizeProgram(program, language);
  const en = language === 'en';

  const whatsappLink = `https://wa.me/${WHATSAPP_NUMBER.replace('+', '')}?text=${encodeURIComponent(en ? `Hello! I would like to book the ${shown.name} excursion.` : `Szia! Érdekelne a(z) ${program.name} program.`)}`;

  // Parse description: split by double newlines
  const blocks = shown.fullDescription.split('\n\n');

  return (
    <>
      <main className="mx-auto max-w-[900px] px-4 pb-16 pt-24">
        <nav aria-label={en ? 'Breadcrumb' : 'Navigációs útvonal'} className="mb-5 flex flex-wrap items-center gap-2 text-sm text-sky-700">
          <Link to="/">{en ? 'Home' : 'Főoldal'}</Link><span aria-hidden="true">/</span>
          <Link to="/programok">{en ? 'Excursions' : 'Programok'}</Link><span aria-hidden="true">/</span>
          <span className="text-slate-600">{shown.name}</span>
        </nav>
        <div className="overflow-hidden rounded-2xl border bg-[#fafafa] shadow-sm">
        {/* Image */}
        <div className={program.flightCover ? "relative aspect-[16/10] sm:aspect-[16/9]" : "relative h-52 sm:h-60"}>
          <img src={shown.image} alt={shown.name} className={`w-full h-full object-cover ${program.flightCover ? "object-top" : ""}`} />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          {/* Price on image */}
          <div className="absolute bottom-4 left-5">
            <p className="text-white/70 text-xs font-medium mb-0.5">{en ? 'From' : 'Már'}</p>
            <p className="text-white font-extrabold text-4xl leading-none">€{shown.price}<span className="text-lg font-semibold">/{program.flightCover ? (en ? 'adult' : 'felnőtt') : (en ? 'person' : 'fő')}</span></p>
            {shown.childPrice && (
              <p className="text-white/80 text-xs mt-1">{en ? 'Child' : 'Gyermek'}: {shown.childPrice}</p>
            )}
          </div>
        </div>

        {program.gallery && program.gallery.length > 1 && (
          <div className="grid grid-cols-4 gap-1.5 bg-white p-2">
            {program.gallery.map((image, index) => (
              <img
                key={image}
                src={image}
                alt={`${shown.name} – ${index + 1}`}
                className="h-20 w-full rounded-md object-cover"
                loading="lazy"
              />
            ))}
          </div>
        )}

        {/* Hot Air Balloon Option */}
        {program.hasBalloonOption && program.balloonPrice && (
          <div className="mx-4 -mt-4 relative z-10">
            <div className="bg-gradient-to-r from-[#f59e0b] to-[#f97316] rounded-xl p-4 shadow-lg flex items-center gap-3">
              <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
                <Clock size={20} className="text-white" />
              </div>
              <div>
                <p className="text-white font-bold text-sm">+ {en ? 'Hot-air balloon option' : 'Hőlégballon opció'}: {program.balloonPrice}</p>
                <p className="text-white/80 text-xs">{en ? 'Fly above Luxor at sunrise' : 'Repülj Luxor felett napfelkeltekor'}</p>
              </div>
            </div>
          </div>
        )}

        {/* Content */}
        <div className="p-5 space-y-5">

          {/* Title & Tagline */}
          <div>
            <h1 className="text-[#1e293b] font-bold text-2xl sm:text-3xl leading-snug">{shown.name}</h1>
            <p className="text-[#64748b] text-sm mt-1.5 leading-relaxed">{shown.tagline}</p>
          </div>

          {/* STRONG headline sentence */}
          <div className="bg-[#0284c7] rounded-xl p-4 text-center shadow-md">
            <p className="text-white font-bold text-base leading-snug">
              {program.requiresAdvancePayment
                ? BOOKING_COPY[language].advanceProgram
                : program.bookingOnRequest
                  ? (en ? 'Message us on WhatsApp to confirm availability and booking details.' : 'A szabad helyekről és a foglalásról érdeklődj WhatsAppon.')
                  : (en ? 'Simple booking on WhatsApp – we organise the rest.' : 'WhatsAppos készpénzes foglalásnál nem kell előre fizetni.')}
            </p>
          </div>

          {/* Never show pay-on-departure terms for advance-payment programmes. */}
          {!program.bookingOnRequest && <div className="bg-white rounded-xl p-4 border border-[#e2e8f0] space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 bg-[#e0f2fe] rounded-lg flex items-center justify-center flex-shrink-0">
                <Bus size={16} className="text-[#0284c7]" />
              </div>
              <div>
                <p className="text-[#1e293b] font-semibold text-sm">{en ? 'Hotel-to-hotel transfer' : 'Hotel–hotel transzfer'}</p>
                <p className="text-[#64748b] text-xs">{en ? 'Pick-up and return at your accommodation' : 'Az ajtód elől indulunk, oda is viszünk vissza'}</p>
              </div>
            </div>
            {!program.requiresAdvancePayment && <>
              <div className="h-px bg-[#f1f5f9]" />
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 bg-[#fee2e2] rounded-lg flex items-center justify-center flex-shrink-0">
                  <Ban size={16} className="text-[#ef4444]" />
                </div>
                <div>
                  <p className="text-[#1e293b] font-semibold text-sm">{en ? 'Easy booking' : 'Készpénznél nincs előrefizetés'}</p>
                  <p className="text-[#64748b] text-xs">{en ? 'Contact us on WhatsApp to reserve your place' : 'Készpénznél nem kell előre fizetni'}</p>
                </div>
              </div>
              <div className="h-px bg-[#f1f5f9]" />
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 bg-[#d1fae5] rounded-lg flex items-center justify-center flex-shrink-0">
                  <CreditCard size={16} className="text-[#10b981]" />
                </div>
                <div>
                  <p className="text-[#1e293b] font-semibold text-sm">{en ? 'Flexible payment' : 'Fizetés a program indulásakor'}</p>
                  <p className="text-[#64748b] text-xs">Revolut / Wise / EUR / USD</p>
                </div>
              </div>
            </>}
          </div>

          }

          {/* Duration & Availability */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white rounded-xl p-3.5 border border-[#e2e8f0]">
              <div className="flex items-center gap-1.5 mb-1">
                <Clock size={14} className="text-[#0284c7]" />
                <span className="text-[#64748b] text-xs font-medium">{program.flightCover ? (en ? 'Flight departure times' : 'Járatok indulása') : (en ? 'Duration' : 'Időtartam')}</span>
              </div>
              <p className="text-[#1e293b] font-semibold text-sm">{shown.duration}</p>
            </div>
            <div className="bg-white rounded-xl p-3.5 border border-[#e2e8f0]">
              <div className="flex items-center gap-1.5 mb-1">
                <Calendar size={14} className="text-[#0284c7]" />
                <span className="text-[#64748b] text-xs font-medium">{en ? 'Availability' : 'Elérhetőség'}</span>
              </div>
              <p className="text-[#1e293b] font-semibold text-sm">{shown.availability}</p>
            </div>
          </div>

          {/* Guide Info - BIGGER, more prominent */}
          {shown.guideInfo && (
            <div className="bg-gradient-to-br from-[#0284c7] to-[#0369a1] rounded-xl p-5 shadow-md">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
                  <Languages size={22} className="text-white" />
                </div>
                <div>
                  <p className="text-white font-bold text-sm mb-2">{en ? 'Guide' : 'Idegenvezetés'}</p>
                  {shown.guideInfo.split('\n').map((line, i) => (
                    <p key={i} className="text-white/90 text-sm leading-relaxed">{line}</p>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Full Description Blocks */}
          <div className="space-y-5">
            {blocks.map((block, idx) => {
              const lines = block.split('\n').filter(l => l.trim());
              if (lines.length === 0) return null;

              const firstLine = lines[0];
              const restLines = lines.slice(1);

              // Check for bullet points anywhere in block
              const hasBullets = block.includes('•');

              // Schedule change warning
              if (firstLine.includes('sorrendje változhat')) {
                return (
                  <div key={idx} className="bg-[#fef3c7] rounded-lg p-3.5 flex items-start gap-2.5 border border-[#fcd34d]">
                    <AlertTriangle size={18} className="text-[#f59e0b] mt-0.5 flex-shrink-0" />
                    <p className="text-[#92400e] text-sm leading-relaxed">{firstLine}</p>
                  </div>
                );
              }

              // Bullet highlight box → BLUE
              if (hasBullets) {
                return (
                  <div key={idx} className="bg-[#eff6ff] rounded-xl p-4 border border-[#93c5fd]">
                    <h3 className="text-[#1e40af] font-bold text-sm mb-3">{firstLine}</h3>
                    <ul className="space-y-2.5">
                      {restLines.map((line, lIdx) => (
                        line.trim() && (
                          <li key={lIdx} className="flex items-start gap-2.5 text-sm text-[#1d4ed8]">
                            <span className="w-2 h-2 rounded-full bg-[#3b82f6] mt-1.5 flex-shrink-0" />
                            <span>{line.replace('• ', '')}</span>
                          </li>
                        )
                      ))}
                    </ul>
                  </div>
                );
              }

              // "Az ár tartalmazza:" → GREEN
              if (firstLine.toLowerCase().startsWith('az ár tartalmaz') || firstLine.toLowerCase().startsWith('what is included')) {
                return (
                  <div key={idx} className="bg-[#f0fdf4] rounded-xl p-4 border border-[#10b981]/30">
                    <div className="flex items-center gap-2 mb-3">
                      <Sparkles size={14} className="text-[#10b981]" />
                      <h3 className="text-[#1e293b] font-bold text-sm">{firstLine}</h3>
                    </div>
                    <ul className="space-y-2.5">
                      {restLines.map((line, lIdx) => (
                        line.trim() && (
                          <li key={lIdx} className="flex items-start gap-2.5 text-sm text-[#475569]">
                            <span className="w-2 h-2 rounded-full bg-[#10b981] mt-1.5 flex-shrink-0" />
                            <span>{line.replace('– ', '')}</span>
                          </li>
                        )
                      ))}
                    </ul>
                  </div>
                );
              }

              // "Az ár nem tartalmazza:" → GREEN (same as includes)
              if (firstLine.toLowerCase().startsWith('az ár nem tartalmaz') || firstLine.toLowerCase().startsWith('not included')) {
                return (
                  <div key={idx} className="bg-[#f0fdf4] rounded-xl p-4 border border-[#10b981]/30">
                    <div className="flex items-center gap-2 mb-3">
                      <Info size={14} className="text-[#059669]" />
                      <h3 className="text-[#1e293b] font-bold text-sm">{firstLine}</h3>
                    </div>
                    <ul className="space-y-2.5">
                      {restLines.map((line, lIdx) => (
                        line.trim() && (
                          <li key={lIdx} className="flex items-start gap-2.5 text-sm text-[#475569]">
                            <span className="w-2 h-2 rounded-full bg-[#10b981] mt-1.5 flex-shrink-0" />
                            <span>{line.replace('– ', '')}</span>
                          </li>
                        )
                      ))}
                    </ul>
                  </div>
                );
              }

              // "Gyermekek:" → RED box
              if (firstLine.toLowerCase().startsWith('gyermekek') || firstLine.toLowerCase().startsWith('children')) {
                return (
                  <div key={idx} className="bg-[#fef2f2] rounded-xl p-4 border border-[#fca5a5]">
                    <h3 className="text-[#dc2626] font-bold text-sm mb-3">{firstLine}</h3>
                    <ul className="space-y-2.5">
                      {restLines.map((line, lIdx) => (
                        line.trim() && (
                          <li key={lIdx} className="flex items-start gap-2.5 text-sm text-[#475569]">
                            <span className="w-2 h-2 rounded-full bg-[#ef4444] mt-1.5 flex-shrink-0" />
                            <span>{line.replace('– ', '')}</span>
                          </li>
                        )
                      ))}
                    </ul>
                  </div>
                );
              }

              // "Fontos információk:" → ORANGE box
              if (firstLine.toLowerCase().startsWith('fontos információk') || firstLine.toLowerCase().startsWith('important information')) {
                return (
                  <div key={idx} className="bg-[#fff7ed] rounded-xl p-4 border border-[#fed7aa]">
                    <h3 className="text-[#c2410c] font-bold text-sm mb-3">{firstLine}</h3>
                    <ul className="space-y-2.5">
                      {restLines.map((line, lIdx) => (
                        line.trim() && (
                          <li key={lIdx} className="flex items-start gap-2.5 text-sm text-[#475569]">
                            <span className="w-2 h-2 rounded-full bg-[#f97316] mt-1.5 flex-shrink-0" />
                            <span>{line.replace('– ', '')}</span>
                          </li>
                        )
                      ))}
                    </ul>
                  </div>
                );
              }

              // Regular paragraph
              return (
                <div key={idx} className="text-[#475569] text-sm leading-relaxed space-y-1.5">
                  {lines.map((line, lIdx) => (
                    <p key={lIdx}>{line}</p>
                  ))}
                </div>
              );
            })}
          </div>

          <GuestPhotoStrip programId={program.id} />

          {/* Program-specific information is in the description for on-request offers. */}
          {!program.bookingOnRequest && !program.requiresAdvancePayment && <div className="bg-[#fff7ed] rounded-xl p-4 border border-[#fed7aa]">
            <h4 className="text-[#92400e] font-bold text-sm mb-3">{en ? 'Important information' : 'Fontos információk'}</h4>
            <div className="text-[#a16207] text-sm leading-relaxed whitespace-pre-line">
              {en ? 'Please bring your hotel name, room number and a reachable phone number. The exact pick-up time is confirmed on the evening before departure. Transfer surcharges may apply from Makadi, Sahl Hasheesh and Safaga.' : IMPORTANT_INFO}
            </div>
          </div>

          }

          {cardSlugs.includes(program.id) && <Link reloadDocument to={`/foglalas/${program.id}`} className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-700 py-4 font-bold text-white"><CreditCard size={22} /> {en ? 'Book and pay by card' : 'Foglalás és kártyás fizetés'}</Link>}
          {!cardSlugs.includes(program.id) && program.id.endsWith('-repulovel') && <Link reloadDocument to={`/foglalas/${program.id}`} className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-sky-700 py-4 font-bold text-sky-800"><MessageCircle size={22} /> {en ? 'Choose a date and request booking' : 'Dátumválasztás és foglalási kérés'}</Link>}
          {/* WhatsApp CTA */}
          <a
            href={whatsappLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full bg-[#25d366] hover:bg-[#128c7e] text-white font-bold py-4 rounded-xl transition-all hover:scale-[1.02] shadow-lg text-base"
          >
            <MessageCircle size={22} />
            {program.bookingOnRequest ? (en ? 'Ask on WhatsApp' : 'Érdeklődés WhatsAppon') : (en ? 'Book on WhatsApp' : 'Foglalás WhatsAppon')}
          </a>
        </div>
        </div>
        <Link to="/programok" className="mt-6 inline-flex items-center gap-2 font-semibold text-sky-700"><ArrowLeft size={18} />{en ? 'All excursions' : 'Összes program'}</Link>
      </main>
    </>
  );
}
