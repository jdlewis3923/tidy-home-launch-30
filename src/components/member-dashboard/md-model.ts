/**
 * Member dashboard view model (owner mockups, Jan 2 2027). Pure: built only from the signed-in member's records
 * (subscription, visit feed, founding grant, open booking) — never sample values. Tested in member-dashboard.test.ts.
 */
import { CLEANING_MONTHLY, BILLED_MONTHLY, SHINE_MONTHLY } from '@/lib/pricing-canon';

export type MdService = 'cleaning' | 'lawn' | 'detailing';
export type MdStatus = 'scheduled' | 'complete' | 'skipped' | 'canceled' | 'rescheduled';
export type MdVisit = {
  id: string; date: string; service: MdService; carWash: boolean; status: MdStatus; rawStatus: string;
  window: string | null; pro: string | null; movedFrom: string | null; completedAt: string | null;
};
export type RawVisit = {
  id: string; visit_date: string | null; service: string | null; visit_kind?: string | null; status: string | null;
  time_window?: string | null; crew_name?: string | null; moved_from_date?: string | null; completed_at?: string | null;
};

const SVC: MdService[] = ['cleaning', 'lawn', 'detailing'];
export const asService = (s: string | null | undefined): MdService => (s === 'lawn' ? 'lawn' : s === 'detailing' || s === 'car_wash' || s === 'car' ? 'detailing' : 'cleaning');
export const localISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function toMdVisit(v: RawVisit): MdVisit | null {
  const date = String(v.visit_date ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const raw = String(v.status ?? 'scheduled');
  const moved = v.moved_from_date ? String(v.moved_from_date).slice(0, 10) : null;
  const status: MdStatus = raw === 'complete' || raw === 'completed' ? 'complete' : raw === 'skipped' ? 'skipped' : raw === 'canceled' || raw === 'cancelled' ? 'canceled'
    : moved && moved !== date ? 'rescheduled' : 'scheduled';
  return { id: v.id, date, service: asService(v.visit_kind === 'car_wash' ? 'car_wash' : v.service), carWash: v.visit_kind === 'car_wash', status, rawStatus: raw,
    window: v.time_window ?? null, pro: v.crew_name ?? null, movedFrom: moved, completedAt: v.completed_at ?? null };
}

/** Upcoming = today or later and still on (scheduled or moved). Next = the earliest; ties keep every same-day visit. */
export function scheduleFacts(visits: MdVisit[], today: string) {
  const sorted = [...visits].sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = sorted.filter((v) => v.date >= today && (v.status === 'scheduled' || v.status === 'rescheduled'));
  const next = upcoming[0] ?? null;
  const sameDay = next ? upcoming.filter((v) => v.date === next.date) : [];
  const completed = sorted.filter((v) => v.status === 'complete');
  const last = completed[completed.length - 1] ?? null;
  return { upcoming, next, sameDay, last, completedCount: completed.length };
}

/** Starting ("From") prices and the tier they describe — the pricing canon's smallest size, as published. */
export const FROM: Record<MdService, { cents: number; detailEn: string; detailEs: string }> = {
  cleaning: { cents: CLEANING_MONTHLY[1].monthly * 100, detailEn: 'Monthly · Size 1', detailEs: 'Mensual · Tamaño 1' },
  lawn: { cents: BILLED_MONTHLY.lawn[1].monthly * 100, detailEn: 'Monthly · Small lawn', detailEs: 'Mensual · Grama pequeña' },
  detailing: { cents: SHINE_MONTHLY[1] * 100, detailEn: '2 washes/mo · Sedan / coupe', detailEs: '2 lavados/mes · Sedán / coupé' },
};

const CAD_EN: Record<string, string> = { monthly: 'Monthly', biweekly: 'Every 2 weeks', weekly: 'Weekly' };
const CAD_ES: Record<string, string> = { monthly: 'Mensual', biweekly: 'Cada 2 semanas', weekly: 'Semanal' };
const LAWN_EN: Record<string, string> = { '1': 'Small lawn', '2': 'Standard lawn', '3': 'Large lawn' };
const LAWN_ES: Record<string, string> = { '1': 'Grama pequeña', '2': 'Grama estándar', '3': 'Grama grande' };
const CAR_EN: Record<string, string> = { '1': 'Sedan / coupe', '2': 'SUV / minivan', '3': 'Truck / large SUV' };
const CAR_ES: Record<string, string> = { '1': 'Sedán / coupé', '2': 'SUV / minivan', '3': 'Camioneta / SUV grande' };
export const cadenceLabel = (c: string | null | undefined, es: boolean) => (c ? (es ? CAD_ES : CAD_EN)[c] ?? c : '');

/** "Every 2 weeks · Size 2", "Monthly · Small lawn", "2 washes/mo · Sedan / coupe" for a service on the plan. */
export function planDetail(svc: MdService, line: { size?: number | string | null; cadence?: string | null } | undefined, es: boolean): string {
  const size = line?.size != null ? String(line.size) : '';
  const cad = cadenceLabel(line?.cadence ?? null, es);
  if (svc === 'detailing') return [es ? '2 lavados/mes' : '2 washes/mo', size ? (es ? CAR_ES : CAR_EN)[size] ?? '' : ''].filter(Boolean).join(' · ');
  if (svc === 'lawn') return [cad, size ? (es ? LAWN_ES : LAWN_EN)[size] ?? '' : ''].filter(Boolean).join(' · ');
  return [cad, size && size !== 'quote' ? `${es ? 'Tamaño' : 'Size'} ${size}` : size === 'quote' ? (es ? 'Casa grande' : 'Large home') : ''].filter(Boolean).join(' · ');
}

export function greeting(now: Date, es: boolean, first: string, compact: boolean): string {
  const name = first.trim().split(/\s+/)[0] || '';
  if (compact) return es ? `Hola, ${name}.` : `Hey, ${name}.`;
  const h = now.getHours();
  const part = es ? (h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches') : (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');
  return name ? `${part}, ${name}.` : `${part}.`;
}

export const SERVICES = SVC;
