// Booking day recheck (owner, Dec 21 2026): the server accepts a preferred day only when the
// coverage lookup (public.booking_days, read from service_days) offers it for every chosen service.
export const BOOKING_WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const NO_DAY = new Set(['', 'No preference', 'Any day']);
/** True when the customer named no day. */
export const noDayChosen = (day: string | null | undefined) => NO_DAY.has(String(day ?? '').trim());
/** True when the named weekday is one of the covered weekday numbers (1 = Monday … 6 = Saturday). */
export function dayOffered(day: string | null | undefined, weekdays: readonly number[] | null | undefined): boolean {
  if (noDayChosen(day)) return true;
  const n = BOOKING_WEEKDAY_NAMES.indexOf(String(day).trim() as typeof BOOKING_WEEKDAY_NAMES[number]) + 1;
  return n > 0 && (weekdays ?? []).includes(n);
}
/** Weekday number (1 = Monday … 7 = Sunday) of a calendar date. */
export function isoWeekday(dateIso: string): number {
  const d = new Date(`${dateIso.slice(0, 10)}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}
