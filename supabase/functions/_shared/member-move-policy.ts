/** Calendar policy in Miami; exact boundaries are shared by provider moves and tests. */
const DAY = 86400000;
export function miamiDate(at: number): string {
  return new Date(at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}
function monday(date: string): number {
  const d = new Date(`${date}T12:00:00Z`);
  return d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY;
}
export function memberMovePolicy(start: string, target: string, now = Date.now()): { used: boolean; error?: string } {
  const old = Date.parse(start), next = Date.parse(target);
  if (!Number.isFinite(old) || !Number.isFinite(next)) return { used: false, error: 'invalid_date' };
  const hours = (old - now) / 3600000;
  if (hours < 24) return { used: true };
  if (next <= now) return { used: false, error: 'past_date' };
  const from = miamiDate(old), to = miamiDate(next);
  if (from === to) return { used: false, error: 'same_date' };
  if (new Date(`${to}T12:00:00Z`).getUTCDay() === 0) return { used: false, error: 'no_sunday' };
  if (hours >= 48 && Math.abs(Date.parse(to) - Date.parse(from)) > 7 * DAY) return { used: false, error: 'outside_7_days' };
  if (hours < 48 && monday(from) !== monday(to)) return { used: false, error: 'same_week_only' };
  return { used: false };
}