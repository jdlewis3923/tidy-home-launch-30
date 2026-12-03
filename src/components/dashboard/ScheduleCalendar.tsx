/**
 * Tidy — Calm month calendar for the dashboard "Your Schedule" card.
 *
 * Pure presentational: takes a list of visits + selected date, renders a
 * monthly grid with colored service dots and a navy-filled chip for the
 * currently selected day. Click a date → onSelect(iso).
 */
import { ChevronLeft, ChevronRight, Leaf, Home, Car } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AnimatePresence, m as motion } from 'framer-motion';
import withMotion from "@/components/motion/withMotion";
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import type { Tables } from '@/integrations/supabase/types';

// Only the fields this calendar renders — the customer dashboard passes a
// pay-free visit shape, so requiring the full row here would be wrong.
type Visit = Pick<Tables<'visits'>, 'id' | 'visit_date' | 'service' | 'status'>;

const SERVICE_DOT: Record<string, string> = {
  lawn: 'mockup-dot-lawn',
  cleaning: 'mockup-dot-cleaning',
  detailing: 'mockup-dot-car',
};

const WEEK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function ScheduleCalendar({
  visits,
  selectedDate,
  onSelect,
  nextDate,
}: {
  visits: Visit[];
  selectedDate: string;
  onSelect: (iso: string) => void;
  nextDate?: string | null;
}) {
  const { language } = useLanguage();const es=language==='es';
  const [cursor, setCursor] = useState(() => {
    const d = new Date(selectedDate + 'T12:00:00');
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [direction, setDirection] = useState(0);

  const goMonth = (delta: number) => {
    setDirection(delta);
    setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1));
  };

  const visitsByDate = useMemo(() => {
    const map = new Map<string, Set<string>>();
    visits.forEach((v) => {
      if (!map.has(v.visit_date)) map.set(v.visit_date, new Set());
      map.get(v.visit_date)?.add(v.service);
    });
    return map;
  }, [visits]);

  const cells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const startWeekday = first.getDay();
    const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const prevMonthDays = new Date(cursor.getFullYear(), cursor.getMonth(), 0).getDate();

    const arr: { iso: string; day: number; inMonth: boolean }[] = [];

    // Leading days from previous month
    for (let i = startWeekday - 1; i >= 0; i--) {
      const day = prevMonthDays - i;
      const d = new Date(cursor.getFullYear(), cursor.getMonth() - 1, day);
      arr.push({ iso: d.toISOString().slice(0, 10), day, inMonth: false });
    }
    // Current month
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(cursor.getFullYear(), cursor.getMonth(), day);
      arr.push({ iso: d.toISOString().slice(0, 10), day, inMonth: true });
    }
    // Trailing days to fill 6 rows
    while (arr.length % 7 !== 0 || arr.length < 42) {
      const last = arr[arr.length - 1];
      const d = new Date(last.iso + 'T12:00:00');
      d.setDate(d.getDate() + 1);
      arr.push({
        iso: d.toISOString().slice(0, 10),
        day: d.getDate(),
        inMonth: d.getMonth() === cursor.getMonth(),
      });
      if (arr.length >= 42) break;
    }
    return arr;
  }, [cursor]);

  const todayISO = new Date().toISOString().slice(0, 10);

  return (
    <div className="mockup-calendar">
      <div className="mb-3 flex items-center justify-center gap-4">
        <Button variant="ghost"
          type="button"
          aria-label={es?'Mes anterior':'Previous month'}
          onClick={() => goMonth(-1)}
          className="grid h-7 w-7 place-items-center rounded-full text-ink-faint transition hover:bg-cream hover:text-ink"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm font-semibold tracking-tight text-ink min-w-[140px] text-center">
          {cursor.toLocaleDateString(es?'es-US':'en-US', { month: 'long', year: 'numeric' })}
        </span>
        <Button variant="ghost"
          type="button"
          aria-label={es?'Mes siguiente':'Next month'}
          onClick={() => goMonth(1)}
          className="grid h-7 w-7 place-items-center rounded-full text-ink-faint transition hover:bg-cream hover:text-ink"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <div className="relative overflow-hidden">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={cursor.toISOString().slice(0, 7)}
            custom={direction}
            initial={{ opacity: 0, x: direction === 0 ? 0 : direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -24 }}
            transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
            className="grid grid-cols-7 gap-y-2 text-center"
          >
            {(es?['DOM','LUN','MAR','MIÉ','JUE','VIE','SÁB']:WEEK).map((w) => (
              <div key={w} className="text-[10px] font-semibold tracking-[0.12em] text-ink-faint">
                {w}
              </div>
            ))}

            {cells.map((c) => {
              const isSelected = c.iso === selectedDate;
              const isToday = c.iso === todayISO;
              const services = Array.from(visitsByDate.get(c.iso) ?? []);
              return (
                <Button variant="ghost"
                  key={c.iso}
                  type="button"
                  onClick={() => onSelect(c.iso)}
                  aria-label={`${c.iso}${services.length?' · '+services.join(', '):''}`}
                  aria-pressed={isSelected}
                  className={`mockup-calendar-day ${isToday?'is-today':''} ${c.iso===nextDate?'is-next':''} ${isSelected?'is-selected':''} ${!c.inMonth?'is-outside':''}`}
                >
                  <span className="leading-none">{c.day}</span>{c.iso===nextDate&&<span className="mockup-next-icon">{services.includes('lawn')?<Leaf size={12}/>:services.includes('detailing')?<Car size={12}/>:<Home size={12}/>}</span>}
                  {services.length > 0 && (
                    <span className="absolute bottom-1 flex gap-0.5">
                      {services.slice(0, 3).map((s) => (
                        <span
                          key={s}
                          className={`h-1 w-1 rounded-full ${
                            SERVICE_DOT[s] ?? 'mockup-dot-cleaning'
                          } ${isSelected ? 'opacity-90' : ''}`}
                        />
                      ))}
                    </span>
                  )}
                </Button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-4 flex items-center justify-center gap-5 text-[11px] text-ink-faint">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full mockup-dot-lawn" /> {es?'Césped':'Lawn Care'}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full mockup-dot-cleaning" /> {es?'Limpieza':'House Cleaning'}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full mockup-dot-car" /> {es?'Auto':'Car Care'}
        </span>
      </div>
    </div>
  );
}

export default withMotion(ScheduleCalendar);
