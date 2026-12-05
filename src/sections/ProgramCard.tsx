import { Link } from 'react-router-dom';
import { MessageCircle, Info, Clock, Calendar, CreditCard } from 'lucide-react';
import type { Program } from '@/data/programs';
import { WHATSAPP_NUMBER, BOOKING_COPY } from '@/data/programs';
import { localizeProgram, useLanguage } from '@/lib/i18n';

interface ProgramCardProps {
  program: Program;
  index: number;
  cardBookable?: boolean;
}

export default function ProgramCard({ program, index, cardBookable = false }: ProgramCardProps) {
  const { language } = useLanguage();
  const shown = localizeProgram(program, language);
  const en = language === 'en';
  const getCategoryLabel = (cat: string) => {
    switch (cat) {
      case 'tengeri': return en ? 'Sea trip' : 'Tengeri';
      case 'sivatagi': return en ? 'Desert' : 'Sivatagi';
      case 'varosnezes': return en ? 'Sightseeing' : 'Városnézés';
      case 'csaldi': return en ? 'Family' : 'Családi';
      default: return cat;
    }
  };

  const getCategoryColor = (cat: string) => {
    switch (cat) {
      case 'tengeri': return 'bg-[#0284c7]';
      case 'sivatagi': return 'bg-[#f59e0b]';
      case 'varosnezes': return 'bg-[#8b5cf6]';
      case 'csaldi': return 'bg-[#10b981]';
      default: return 'bg-[#64748b]';
    }
  };

  const whatsappLink = `https://wa.me/${WHATSAPP_NUMBER.replace('+', '')}?text=${encodeURIComponent(en ? `Hello! I would like to book the ${shown.name} excursion.` : `Szia! Érdekelne a(z) ${program.name} program.`)}`;

  return (
    <div
      className="bg-white rounded-2xl border border-[#e2e8f0] overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col h-full group"
      style={{ animationDelay: `${index * 0.1}s` }}
    >
      {/* Image */}
      <div className="relative aspect-[16/10] overflow-hidden">
        <img
          src={program.image}
          loading="lazy"
          decoding="async"
          width={800}
          height={500}
          alt={shown.name}
          className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ${program.flightCover ? "object-top" : ""}`}
        />
        {/* Category Badge */}
        <span className={`absolute top-3 left-3 ${getCategoryColor(program.category)} text-white text-xs font-semibold px-3 py-1 rounded-full`}>
          {getCategoryLabel(program.category)}
        </span>
        {/* Price badge on image */}
        <div className="absolute bottom-3 right-3 bg-white/95 backdrop-blur-sm rounded-lg px-3 py-1.5 shadow-md">
          <span className="text-[#f97316] font-extrabold text-xl">€{shown.price}</span>
          <span className="text-[#64748b] text-xs ml-0.5">/ {program.flightCover ? (en ? 'adult' : 'felnőtt') : (en ? 'person' : 'fő')}</span>
        </div>
      </div>

      {/* Content */}
      <div className="p-5 flex flex-col flex-grow">
        {/* Title */}
        <h3 className="text-[#1e293b] font-bold text-lg mb-1 leading-snug">
          {shown.name}
        </h3>

        {/* Duration & Availability */}
        <div className="flex flex-wrap gap-2 mb-3 text-xs text-[#64748b]">
          <span className="inline-flex items-center gap-1 bg-[#f1f5f9] rounded-full px-2.5 py-1">
            <Clock size={12} />
            {shown.duration}
          </span>
          <span className="inline-flex items-center gap-1 bg-[#f1f5f9] rounded-full px-2.5 py-1">
            <Calendar size={12} />
            {shown.availability}
          </span>
        </div>

        {/* Tagline */}
        <p className="text-[#64748b] text-sm leading-relaxed mb-2 line-clamp-3 flex-grow">
          {shown.tagline}
        </p>

        {/* Highlight */}
        <p className="text-[#0284c7] font-semibold text-xs mb-4 bg-[#e0f2fe] rounded-lg px-3 py-1.5 inline-block">
          {shown.highlight}
        </p>

        {/* Trust badges */}
        {program.bookingOnRequest ? (
          <div className="flex flex-wrap gap-1.5 mb-4">
            <span className="text-[10px] font-semibold text-[#0284c7] bg-[#e0f2fe] rounded-full px-2 py-0.5">{shown.guideInfo}</span>
            <span className="text-[10px] font-semibold text-[#059669] bg-[#d1fae5] rounded-full px-2 py-0.5">
              {shown.childPrice || (en ? 'Free under 5' : '5 éves kor alatt ingyenes')}
            </span>
          </div>
        ) : (
        <div className="flex flex-wrap gap-1.5 mb-4">
          <span className="text-[10px] font-semibold text-[#0284c7] bg-[#e0f2fe] rounded-full px-2 py-0.5">
            {en ? 'Hotel transfer' : 'Hotel–hotel transzfer'}
          </span>
          <span className="text-[10px] font-semibold text-[#059669] bg-[#d1fae5] rounded-full px-2 py-0.5">
            {program.requiresAdvancePayment ? BOOKING_COPY[language].advanceTitle : (en ? 'No prepayment required' : 'Készpénznél nincs előrefizetés')}
          </span>
          {!program.requiresAdvancePayment && <span className="text-[10px] font-semibold text-[#d97706] bg-[#fef3c7] rounded-full px-2 py-0.5">
            {en ? 'Easy payment' : 'Készpénz: fizetés induláskor'}
          </span>}
        </div>

        )}

        {program.bookingOnRequest && program.requiresAdvancePayment && <p className="mb-4 text-xs font-semibold text-amber-800">
          {BOOKING_COPY[language].advanceTitle}
        </p>}

        {/* Buttons */}
        <div className="flex flex-col gap-2 mt-auto">
          {cardBookable ? (
            <Link
              reloadDocument
              to={`/foglalas/${program.id}`}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-sky-700 px-3 py-2.5 text-center text-sm font-bold text-white transition-colors hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2"
            >
              <CreditCard size={19} className="shrink-0" aria-hidden="true" />
              {en ? 'Book and pay by card now' : 'Foglalás és azonnali kártyás fizetés'}
            </Link>
          ) : program.id.endsWith('-repulovel') ? (
            <Link reloadDocument to={`/foglalas/${program.id}`} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-sky-600 px-3 py-2.5 text-center text-sm font-semibold text-sky-800">
              <Calendar size={17} className="shrink-0" aria-hidden="true" />
              {en ? 'Choose date and request booking' : 'Dátumválasztás és foglalási kérés'}
            </Link>
          ) : null}

          <Link
            to={`/program/${program.id}`}
            className="inline-flex items-center justify-center gap-1.5 text-[#0284c7] hover:text-white hover:bg-[#0284c7] font-medium text-sm py-2.5 transition-all border border-[#0284c7]/30 rounded-lg hover:border-[#0284c7]"
          >
            <Info size={16} />
            {en ? 'View details' : 'Részletek megtekintése'}
          </Link>
          <a
            href={whatsappLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 bg-[#25d366] hover:bg-[#128c7e] text-white font-semibold text-sm py-2.5 rounded-lg transition-all hover:scale-[1.02] shadow-sm"
          >
            <MessageCircle size={16} />
            {program.bookingOnRequest ? (en ? 'Ask on WhatsApp' : 'Érdeklődés WhatsAppon') : (en ? 'Book on WhatsApp' : 'Foglalás WhatsAppon')}
          </a>
        </div>
      </div>
    </div>
  );
}
