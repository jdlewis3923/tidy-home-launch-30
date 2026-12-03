// Mirror of supabase/functions/_shared/cron-stale.ts (parity-tested).
// Stale = no run for 1.5x the job's own longest gap between scheduled runs. UTC, as pg_cron.

function field(spec: string, min: number, max: number): Set<number> | null {
  const out = new Set<number>();
  for (const part of spec.split(',')) {
    const [range, stepRaw] = part.split('/');
    const step = stepRaw ? Number(stepRaw) : 1;
    if (!Number.isInteger(step) || step < 1) return null;
    let lo = min, hi = max;
    if (range !== '*') {
      const [a, b] = range.split('-').map(Number);
      if (!Number.isInteger(a)) return null;
      lo = a; hi = b === undefined ? (stepRaw ? max : a) : b;
      if (!Number.isInteger(hi)) return null;
    }
    for (let v = lo; v <= hi; v += step) out.add(max === 7 && v === 7 ? 0 : v);
  }
  return out;
}

/** Longest gap in minutes between consecutive runs over two weeks, or null if unparseable. */
export function cronMaxGapMinutes(schedule: string): number | null {
  const parts = (schedule ?? '').trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [mi, h, dom, mon, dow] = [field(parts[0], 0, 59), field(parts[1], 0, 23), field(parts[2], 1, 31), field(parts[3], 1, 12), field(parts[4], 0, 7)];
  if (!mi || !h || !dom || !mon || !dow) return null;
  const domAny = parts[2] === '*', dowAny = parts[4] === '*';
  const start = Date.UTC(2026, 0, 5); // fixed Monday keeps results deterministic
  const span = 14 * 24 * 60;
  let first = -1, prev = -1, gap = 0;
  for (let m = 0; m < span; m++) {
    const d = new Date(start + m * 60000);
    if (!mi.has(d.getUTCMinutes()) || !h.has(d.getUTCHours()) || !mon.has(d.getUTCMonth() + 1)) continue;
    const dayOk = domAny && dowAny ? true
      : domAny ? dow.has(d.getUTCDay())
      : dowAny ? dom.has(d.getUTCDate())
      : dom.has(d.getUTCDate()) || dow.has(d.getUTCDay());
    if (!dayOk) continue;
    if (first < 0) first = m;
    if (prev >= 0) gap = Math.max(gap, m - prev);
    prev = m;
  }
  if (first < 0) return null;
  gap = Math.max(gap, span - prev + first); // wrap-around gap
  return gap;
}

export function isCronStale(schedule: string, minutesSince: number | null, active: boolean, fallback: boolean): boolean {
  if (!active) return false;
  const gap = cronMaxGapMinutes(schedule);
  if (gap === null) return fallback;
  if (minutesSince === null) return true;
  return minutesSince > gap * 1.5;
}
