/**
 * HIRING TRIGGERS — pure math. Mirrored byte-for-byte to
 * supabase/functions/_shared/hiring-triggers.ts (parity-tested).
 *
 * Hiring takes ~26 days, so colours key off a 26-day forecast, except RED,
 * which keys off saturation today (a full day stops taking bookings now).
 */

export type TriggerService = 'cleaning' | 'lawn' | 'car';
export type TriggerColor = 'green' | 'yellow' | 'orange' | 'red';
export const TRIGGER_SERVICES: TriggerService[] = ['cleaning', 'lawn', 'car'];
export const HIRE_LEAD_DAYS = 26;
export const DROP_WINDOW_DAYS = 21;
export const PACE_WINDOW_DAYS = 7;
export const YELLOW_AT = 0.6;
export const ORANGE_AT = 0.85;
export const RED_AT = 1;
/** Mon..Sat as 1..6 (Sunday is never a service day). */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6];
export const DAY_NAMES: Record<number, string> = { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' };

export interface TriggerConfig {
  cleaning_homes_per_pro: number;
  cleaning_windows_per_day: number;
  lawn_visits_per_day: number;
  car_visits_per_day: number;
}
export const DEFAULT_TRIGGER_CONFIG: TriggerConfig = {
  cleaning_homes_per_pro: 25,
  cleaning_windows_per_day: 3,
  lawn_visits_per_day: 8,
  car_visits_per_day: 6,
};

/** Turns "Monday", "mon", "1" into 1..6; anything else is dropped. */
export function parseWeekdays(days: unknown): number[] {
  if (!Array.isArray(days)) return [];
  const map: Record<string, number> = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  const out = new Set<number>();
  for (const d of days) {
    const s = String(d).trim().toLowerCase();
    const n = Number(s);
    if (Number.isInteger(n) && n >= 1 && n <= 6) out.add(n);
    else if (map[s.slice(0, 3)]) out.add(map[s.slice(0, 3)]);
  }
  return [...out].sort();
}

/** One Pro's capacity in homes, total and per declared weekday. */
export function proCapacity(service: TriggerService, days: number[], cfg: TriggerConfig): { total: number; byDay: Record<number, number> } {
  const byDay: Record<number, number> = {};
  if (!days.length) return { total: 0, byDay };
  if (service === 'cleaning') {
    const total = cfg.cleaning_homes_per_pro;
    for (const d of days) byDay[d] = total / days.length;
    return { total, byDay };
  }
  const per = service === 'lawn' ? cfg.lawn_visits_per_day : cfg.car_visits_per_day;
  for (const d of days) byDay[d] = per;
  return { total: per * days.length, byDay };
}

export function committedLoad(paidMembers: number, openReservations: number): number {
  return paidMembers + 0.5 * openReservations;
}

export function saturation(load: number, capacity: number): number {
  if (capacity > 0) return load / capacity;
  return load > 0 ? Infinity : 0;
}

export interface DropResponse { doors: number; daysSinceDrop: number; reservations: number }

/** Reservations a drop should still bring, from its own pace so far, while it is within 21 days. */
export function dropExpectedReservations(d: DropResponse): number {
  if (d.daysSinceDrop >= DROP_WINDOW_DAYS || d.daysSinceDrop < 0) return 0;
  const pace = d.reservations / Math.max(d.daysSinceDrop, 1);
  return pace * (DROP_WINDOW_DAYS - d.daysSinceDrop);
}

export function per1000(count: number, doors: number): number | null {
  return doors > 0 ? (count / doors) * 1000 : null;
}

/** current load + (7-day reservation pace x 26/7) + expected reservations from drops still within 21 days. */
export function forecastLoad(currentLoad: number, reservationsLast7: number, drops: DropResponse[]): number {
  const pace = reservationsLast7 * (HIRE_LEAD_DAYS / PACE_WINDOW_DAYS);
  return currentLoad + pace + drops.reduce((s, d) => s + dropExpectedReservations(d), 0);
}

export function triggerColor(forecastSat: number, currentSat: number): TriggerColor {
  if (currentSat >= RED_AT) return 'red';
  if (forecastSat >= ORANGE_AT) return 'orange';
  if (forecastSat >= YELLOW_AT) return 'yellow';
  return 'green';
}

/** Days at 100% while another declared day still has room — the next Pro must cover them. */
export function fullDaysNeedingCover(loadByDay: Record<number, number>, capByDay: Record<number, number>): number[] {
  const sat = (d: number) => saturation(loadByDay[d] ?? 0, capByDay[d] ?? 0);
  const covered = WEEKDAYS.filter((d) => (capByDay[d] ?? 0) > 0);
  const full = WEEKDAYS.filter((d) => (loadByDay[d] ?? 0) > 0 && sat(d) >= RED_AT);
  const open = covered.filter((d) => sat(d) < RED_AT);
  return open.length ? full : [];
}

/** Members/reservations with no known day are spread over covered days in proportion to capacity. */
export function spreadByDay(known: Record<number, number>, unknown: number, capByDay: Record<number, number>): Record<number, number> {
  const out: Record<number, number> = { ...known };
  const capTotal = WEEKDAYS.reduce((s, d) => s + (capByDay[d] ?? 0), 0);
  for (const d of WEEKDAYS) {
    const share = capTotal > 0 ? (capByDay[d] ?? 0) / capTotal : 1 / WEEKDAYS.length;
    out[d] = (out[d] ?? 0) + unknown * share;
  }
  return out;
}

export const NEXT_ACTION: Record<TriggerColor, (label: string) => string> = {
  green: () => 'No hiring action needed.',
  yellow: (l) => `Start recruiting ${l}: open or boost the Indeed post.`,
  orange: (l) => `Advance a bench candidate for ${l}: start the background check and insurance on the top bench candidate.`,
  red: (l) => `Waitlist on for ${l}: full days stop taking new bookings; founding spots are held 30 days until capacity is added.`,
};
