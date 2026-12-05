import { DayPicker } from 'react-day-picker'
import { hu, enGB } from 'date-fns/locale'
import { useLanguage } from '@/lib/i18n'
import { isOperatingDate } from '@/lib/bookingClient'

export default function BookingCalendar({ selected, onSelect, weekdays, canSelect, disabled = false }: { selected?: Date; onSelect: (value: Date | undefined) => void; weekdays: number[]; canSelect?: (date: Date) => boolean; disabled?: boolean }) {
  const { language } = useLanguage()
  return <DayPicker mode="single" selected={selected} onSelect={onSelect} locale={language === 'en' ? enGB : hu} weekStartsOn={1} disabled={(date) => disabled || !isOperatingDate(date, weekdays) || (canSelect ? !canSelect(date) : false)} showOutsideDays className="w-fit rounded-2xl border border-sky-100 bg-sky-50/40 p-3" classNames={{
    months: 'relative', month: 'space-y-3', month_caption: 'flex h-9 items-center justify-center px-10 text-sm font-bold text-slate-900', caption_label: 'capitalize', nav: 'absolute inset-x-0 top-0 flex justify-between', button_previous: 'grid h-9 w-9 place-items-center rounded-lg text-sky-700 hover:bg-sky-100', button_next: 'grid h-9 w-9 place-items-center rounded-lg text-sky-700 hover:bg-sky-100', chevron: 'h-4 w-4 fill-current', month_grid: 'border-collapse', weekdays: 'text-slate-500', weekday: 'h-8 w-10 text-xs font-medium', day: 'h-10 w-10 p-0 text-center text-sm', day_button: 'h-10 w-10 rounded-lg outline-none transition hover:bg-sky-100 focus:ring-2 focus:ring-sky-500', selected: '[&>button]:bg-sky-600 [&>button]:font-bold [&>button]:text-white', today: '[&>button]:ring-1 [&>button]:ring-sky-200', disabled: 'opacity-25 [&>button]:cursor-not-allowed [&>button]:hover:bg-transparent', outside: 'text-slate-400', hidden: 'invisible',
  }} />
}
