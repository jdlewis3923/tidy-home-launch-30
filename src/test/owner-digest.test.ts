import { describe, it, expect } from 'vitest';
import { cleanDigest, isQaOwnerItem, ownerDigestSms } from '../../supabase/functions/_shared/owner-digest';

const items = [
  { severity: 'urgent', title: 'No Pro for tomorrow: QA (cleaning)' },
  { severity: 'urgent', title: 'Pro 30+ min late: QA' },
  { severity: 'info', title: 'Example exception (test run): digests' },
  { severity: 'high', title: '21 social posts not confirmed live' },
  { severity: 'high', title: '22 social posts not confirmed live' },
  { severity: 'urgent', title: 'Text failures 6% this week' },
  { severity: 'normal', title: 'New applicant not texted yet: Susan Battah' },
];
describe('owner digest', () => {
  it('excludes QA/test items', () => {
    expect(isQaOwnerItem('Pro 30+ min late: QA')).toBe(true);
    expect(isQaOwnerItem('x', true)).toBe(true);
    expect(isQaOwnerItem('Text failures 6% this week')).toBe(false);
  });
  it('collapses social lines into one', () => {
    const out = cleanDigest(items).map((i) => i.title);
    expect(out.filter((t) => t.includes('social') || t.startsWith('Social'))).toEqual(['Social: 22 posts not confirmed live']);
    expect(out.some((t) => /QA|test run/.test(t))).toBe(false);
  });
  it('fits one SMS segment', () => {
    const sms = ownerDigestSms('9PM', items);
    expect(sms).toBe('Tidy 9PM: 1 urgent, 3 open. Top: Text failures 6% this week. Details in email.');
    const long = ownerDigestSms('9AM', [{ severity: 'urgent', title: 'x'.repeat(400) }]);
    expect(long.length).toBeLessThanOrEqual(160);
  });
});
