import { describe, expect, it } from 'vitest';
import { confirmationWeek } from '../../supabase/functions/_shared/reservation-emails';
import type { LaunchConfig } from '../../supabase/functions/_shared/launch';

const cfg = {cleaning:{conversion_date:'2026-11-30',first_visit_date:'2026-12-14'}} as LaunchConfig;
describe('Reservation confirmation timing', () => {
  it('uses the week before first visits when conversion is past on December 2', () => {
    expect(confirmationWeek(cfg, ['cleaning'], new Date('2026-12-02T21:01:00Z'))).toBe('2026-12-07');
  });
  it('retains a future conversion date', () => {
    expect(confirmationWeek(cfg, ['cleaning'], new Date('2026-11-29T12:00:00Z'))).toBe('2026-11-30');
  });
  it('never returns a past confirmation date', () => {
    expect(confirmationWeek(cfg, ['cleaning'], new Date('2026-12-10T12:00:00Z'))).toBeNull();
  });
});