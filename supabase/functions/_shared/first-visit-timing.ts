// First-visit timing (owner, Dec 21 2026). Once the owner confirms a first-visit date, the card link
// goes 48 hours before that visit, one reminder at 24 hours if the card is still unconfirmed, then an owner alert.
// Pure rules; `first-visit-run` does the sending on the hourly tick.
export const INVITE_HOURS = 48;
export const REMINDER_HOURS = 24;
export const ALERT_HOURS = 12;

/** Offset of America/New_York from UTC, in hours, on a calendar date (DST-aware). */
function easternOffsetHours(dateIso: string): number {
  const noon = new Date(`${dateIso.slice(0, 10)}T12:00:00Z`);
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(noon));
  return 12 - hour;
}
/** The instant the first visit starts: 8 AM Eastern for a morning window, noon for an afternoon one. */
export function visitStart(firstVisitOn: string, window?: string | null): Date {
  const hour = /afternoon|tarde/i.test(String(window ?? '')) ? 12 : 8;
  return new Date(Date.parse(`${firstVisitOn.slice(0, 10)}T00:00:00Z`) + (hour + easternOffsetHours(firstVisitOn)) * 3_600_000);
}
export type VisitStep = 'invite' | 'reminder' | 'alert';
type Row = { status: string; first_visit_on: string | null; assigned_window?: string | null };
/**
 * What is due now for one booking. `sent` holds the steps already claimed for this date.
 * Nothing is due without a confirmed date, after the card is confirmed (converted), or once the visit has started.
 */
export function visitStepDue(r: Row, sent: readonly VisitStep[], now: Date): VisitStep | null {
  if (!r.first_visit_on || (r.status !== 'reserved' && r.status !== 'invited')) return null;
  const hoursLeft = (visitStart(r.first_visit_on, r.assigned_window).getTime() - now.getTime()) / 3_600_000;
  if (hoursLeft <= 0 || hoursLeft > INVITE_HOURS) return null;
  if (!sent.includes('invite')) return 'invite';
  if (hoursLeft <= REMINDER_HOURS && !sent.includes('reminder')) return 'reminder';
  if (hoursLeft <= ALERT_HOURS && sent.includes('reminder') && !sent.includes('alert')) return 'alert';
  return null;
}
