import { useEffect, useState } from 'react';
import { bookingRequest } from '@/lib/bookingClient';
import { Anchor, Sun, Landmark, Users, LayoutGrid, Gift } from 'lucide-react';
import { programs, categories } from '@/data/programs';
import ProgramCard from './ProgramCard';
import { Link } from 'react-router-dom';
import { useLanguage } from '@/lib/i18n';

const iconMap: Record<string, React.ElementType> = {
  Anchor,
  Sun,
  Landmark,
  Users,
};

// Sort only the public card grid; keep the canonical catalog order for other flows.
const programsByPrice = [...programs].sort((a, b) => a.price - b.price)

export default function ProgramsSection() {
  const { language } = useLanguage();
  const en = language === 'en';
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [cardSlugs, setCardSlugs] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const controller = new AbortController();
    bookingRequest<{ enabled: boolean; programs: { slug: string }[] }>('catalog', { signal: controller.signal })
      .then(({enabled, programs}) => {
        if (!controller.signal.aborted)
          setCardSlugs(new Set(enabled ? programs.map(p => p.slug) : []));
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);


  const filteredPrograms = activeCategory === 'all'
    ? programsByPrice
    : programsByPrice.filter((p) => p.category === activeCategory);

  return (
    <section id="programok" className="py-16 sm:py-20 bg-white">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        {/* Section Header */}
        <div className="text-center mb-10">
          <h2 className="text-[#1e293b] font-bold text-3xl sm:text-4xl mb-3">
            {en ? 'Our excursions' : 'Programjaink'}
          </h2>
          <p className="text-[#64748b] text-base sm:text-lg max-w-xl mx-auto">
            {en ? 'Choose a category and find the perfect Hurghada experience' : 'Válassz a kategóriák közül és találd meg a tökéletes programot'}
          </p>
        </div>

        <Link to="/ajanlatok" className="group mx-auto mb-7 flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-950 hover:bg-emerald-100 sm:px-5">
          <span className="flex min-w-0 items-center gap-3"><Gift size={23} className="shrink-0 text-emerald-700" aria-hidden /><span><strong className="block text-sm font-black tracking-wide sm:text-base">{en?'FREE SUPER SAFARI':'INGYEN SUPER SAFARI'}</strong><span className="text-xs sm:text-sm">{en?'With three different paid excursions':'Három különböző fizetős program mellé'}</span></span></span>
          <span className="text-sm font-bold underline decoration-emerald-400 underline-offset-4">{en?'Offer details':'Akció részletei'}</span>
        </Link>

        {/* Category Tabs */}
        <div className="flex flex-wrap justify-center gap-2 sm:gap-3 mb-10">
          <button
            onClick={() => setActiveCategory('all')}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-medium text-sm transition-all duration-300 ${
              activeCategory === 'all'
                ? 'bg-[#0284c7] text-white shadow-md'
                : 'bg-[#f1f5f9] text-[#64748b] hover:bg-[#e2e8f0] hover:text-[#1e293b]'
            }`}
          >
            <LayoutGrid size={16} />
            {en ? 'All excursions' : 'Összes program'}
          </button>
          {categories.map((cat) => {
            const Icon = iconMap[cat.icon];
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-medium text-sm transition-all duration-300 ${
                  isActive
                    ? 'bg-[#0284c7] text-white shadow-md'
                    : 'bg-[#f1f5f9] text-[#64748b] hover:bg-[#e2e8f0] hover:text-[#1e293b]'
                }`}
              >
                {Icon && <Icon size={16} />}
                {en ? ({ tengeri: 'Sea trips', sivatagi: 'Desert trips', varosnezes: 'Sightseeing', csaldi: 'Family activities' }[cat.id]) : cat.label}
              </button>
            );
          })}
        </div>

        {/* Program Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPrograms.map((program, idx) => (
            <ProgramCard
              key={program.id}
              program={program}
              index={idx}
              cardBookable={cardSlugs.has(program.id)}
            />
          ))}
        </div>

        {/* Empty State */}
        {filteredPrograms.length === 0 && (
          <div className="text-center py-12 text-[#64748b]">
            {en ? 'There are currently no excursions in this category.' : 'Ebben a kategóriában jelenleg nincsenek programok.'}
          </div>
        )}
      </div>

    </section>
  );
}
