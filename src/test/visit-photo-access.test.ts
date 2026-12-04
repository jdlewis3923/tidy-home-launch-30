import { describe, expect, it } from 'vitest';
import { memberPhotoSeconds } from '../../supabase/functions/_shared/visit-photo-access';
describe('30-day member photo access, permanent internal retention', () => {
  const completed = '2026-12-04T08:00:00Z';
  it('allows access before 30 days', () => expect(memberPhotoSeconds(completed, Date.parse('2027-01-03T07:59:00Z'))).toBe(60));
  it('hides photos at exactly 30 days', () => expect(memberPhotoSeconds(completed, Date.parse('2027-01-03T08:00:00Z'))).toBe(0));
  it('does not restart access when an email is delayed', () => expect(memberPhotoSeconds(completed, Date.parse('2026-12-14T08:00:00Z'), 30 * 86400)).toBe(20 * 86400));
  it('fails closed without a valid completed visit', () => { expect(memberPhotoSeconds(null)).toBe(0); expect(memberPhotoSeconds('invalid')).toBe(0); });
});