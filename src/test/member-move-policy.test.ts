import { describe, expect, it } from 'vitest';
import { memberMovePolicy } from '../../supabase/functions/_shared/member-move-policy';
describe('member move policy', () => {
  const start = '2026-12-21T14:00:00Z';
  it('48h is free within seven days', () => {
    expect(memberMovePolicy(start, '2026-12-28T14:00:00Z', Date.parse(start) - 48 * 3600000)).toEqual({ used: false });
    expect(memberMovePolicy(start, '2026-12-29T14:00:00Z', Date.parse(start) - 48 * 3600000).error).toBe('outside_7_days');
  });
  it('24h to less than 48h allows only the same Miami week', () => {
    expect(memberMovePolicy(start, '2026-12-22T14:00:00Z', Date.parse(start) - 24 * 3600000)).toEqual({ used: false });
    expect(memberMovePolicy(start, '2026-12-28T14:00:00Z', Date.parse(start) - 47 * 3600000).error).toBe('same_week_only');
  });
  it('less than 24h counts as used without moving', () => {
    expect(memberMovePolicy(start, '2026-12-22T14:00:00Z', Date.parse(start) - 23 * 3600000)).toEqual({ used: true });
  });
});