import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cronMaxGapMinutes, isCronStale } from '@/lib/cron-stale';

describe('cron stale threshold uses each schedule with a 1.5x buffer', () => {
  it('daily job is not stale at 30h, stale after 36h', () => {
    expect(cronMaxGapMinutes('0 13 * * *')).toBe(1440);
    expect(isCronStale('0 13 * * *', 30 * 60, true, true)).toBe(false);
    expect(isCronStale('0 13 * * *', 37 * 60, true, false)).toBe(true);
  });
  it('weekly Friday job is not stale six days after its run', () => {
    expect(cronMaxGapMinutes('0 14 * * 5')).toBe(7 * 1440);
    expect(isCronStale('0 14 * * 5', 6 * 1440, true, true)).toBe(false);
  });
  it('weekday job allows the weekend gap', () => {
    expect(cronMaxGapMinutes('0 13 * * 1-5')).toBe(3 * 1440);
  });
  it('every-5-minute job is stale after 8 minutes', () => {
    expect(isCronStale('*/5 * * * *', 8, true, false)).toBe(true);
  });
  it('paused jobs are never stale; unparseable schedules keep the database value', () => {
    expect(isCronStale('0 13 * * *', 99999, false, true)).toBe(false);
    expect(isCronStale('30 seconds', 5, true, true)).toBe(true);
  });
  it('edge copy matches browser copy', () => {
    const body = (p: string) => readFileSync(p, 'utf8').split('\n').slice(2).join('\n');
    expect(body('src/lib/cron-stale.ts')).toBe(body('supabase/functions/_shared/cron-stale.ts'));
  });
});
