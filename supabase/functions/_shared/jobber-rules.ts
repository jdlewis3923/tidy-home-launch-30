// Pure Jobber/Connecteam rules (no Deno APIs) — tested in src/test/jobber-rules.test.ts.
export type PoolPro = { connecteam_user_id: number; pro_name: string | null; priority: number };

/** car_wash_key is `wash_{size}_x{washes}` (stripe-webhook carWashKeyFromMeta). */
export function parseCarWashKey(key: string): { size: number; washes: 1 | 2 } {
  const m = String(key).match(/^wash_([123])_x([12])$/);
  if (!m) throw new Error(`car_wash_key_unrecognized: "${key}"`);
  return { size: Number(m[1]), washes: Number(m[2]) as 1 | 2 };
}

/** Primary Pro unless she already has an overlapping shift; then the next; null = open shift. */
export function pickPro(pool: PoolPro[], busy: { connecteam_user_id: number; start_at: string; end_at: string }[], startAt: string, endAt: string, current?: number | null): number | null {
  const s = Date.parse(startAt), e = Date.parse(endAt) > s ? Date.parse(endAt) : s + 3600000;
  const free = (u: number) => !busy.some((b) => Number(b.connecteam_user_id) === u && Date.parse(b.start_at) < e && (Date.parse(b.end_at) > Date.parse(b.start_at) ? Date.parse(b.end_at) : Date.parse(b.start_at) + 3600000) > s);
  const ordered = [...pool].sort((a, b) => a.priority - b.priority);
  // Priority remains authoritative when a moved visit makes the primary available again.
  void current;
  return ordered.find((p) => free(p.connecteam_user_id))?.connecteam_user_id ?? null;
}


/** Car care runs on Saturdays only (one Saturday-only car Pro, owner Dec 21 2026). Members alternate between the
 *  1st/3rd and 2nd/4th Saturdays so each Saturday carries about half of the washes. */
export function carRrule(washes: 1 | 2, group: 0 | 1 = 0): string {
  if (washes === 2) return group === 0 ? 'FREQ=MONTHLY;BYDAY=1SA,3SA' : 'FREQ=MONTHLY;BYDAY=2SA,4SA';
  return group === 0 ? 'FREQ=MONTHLY;BYDAY=2SA' : 'FREQ=MONTHLY;BYDAY=4SA';
}

/** First Saturday on or after the later of the requested start and the car care start date. */
export function carStartDate(requested: string, carFirstVisit: string | null): string {
  const from = carFirstVisit && requested < carFirstVisit ? carFirstVisit : requested;
  const d = new Date(`${from}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
}
