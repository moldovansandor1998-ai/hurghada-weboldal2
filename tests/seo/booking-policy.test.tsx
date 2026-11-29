// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { BOOKING_COPY, programs } from '../../src/data/programs';
import { LanguageProvider, type Language } from '../../src/lib/i18n';
import { AppRoutes } from '../../src/App';
import ProgramCard from '../../src/sections/ProgramCard';

vi.mock('../../src/components/GuestPhotoStrip', () => ({ default: () => null }));

const exceptions = ['mahmya-island', 'luxor-repulovel', 'abu-szimbel-repulovel'];
function view(path: string, lang: Language, children = <AppRoutes />) {
  localStorage.setItem('hurghada-language', lang);
  const html = renderToStaticMarkup(<LanguageProvider><MemoryRouter initialEntries={[path]}>{children}</MemoryRouter></LanguageProvider>);
  return new DOMParser().parseFromString(html, 'text/html').body.textContent || '';
}
afterEach(() => localStorage.clear());

it('marks exactly Mahmya and the two flight tours as requiring advance payment', () => {
  expect(programs.filter(p => p.requiresAdvancePayment).map(p => p.id).sort()).toEqual([...exceptions].sort());
});

it.each(['hu', 'en'] as const)('shows the correct booking rules to visitors in %s', (lang) => {
  const copy = BOOKING_COPY[lang];
  for (const id of exceptions) {
    const text = view('/program/' + id, lang);
    expect(text).toContain(copy.advanceProgram);
    expect(text).not.toMatch(/Nem kell előre fizetni|Nincs előrefizetés|Fizetés a program indulásakor|No prepayment required|Flexible payment/i);
    expect(view('/', lang, <ProgramCard index={0} program={programs.find(p => p.id === id)!} />)).toContain(copy.advanceTitle);
  }
  const regular = view('/program/orange-bay', lang);
  expect(regular).not.toContain(copy.advanceProgram);
  expect(regular).toMatch(lang === 'hu' ? /Nem kell előre fizetni/i : /Flexible payment/i);
  expect(view('/program/orange-bay-hula-hula', lang)).not.toContain(copy.advanceProgram);
  const important = view('/fontos-informaciok', lang);
  expect(important).toContain(copy.advanceGeneral);
  expect(important).toContain(copy.standardGeneral);
  expect(important).toMatch(/2006/);
  expect(important).not.toMatch(/helyet csak a fizetés beérkezése után/i);
});
