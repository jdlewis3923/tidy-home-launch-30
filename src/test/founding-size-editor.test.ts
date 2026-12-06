import { describe, expect, it } from 'vitest';
import { sizeEditorReady, firstMissingSizeService } from '@/lib/foundingSizeEditor';
import { CLEANING_BANDS, LAWN_BANDS, cleaningSizeFromRange, sizeFromTurfSqFt, SHINE_MONTHLY } from '@/lib/pricing-canon';

describe('Founding size editor rules', () => {
  it('requires a cleaning size, frequency and bathrooms', () => {
    expect(sizeEditorReady('cleaning', null, 'weekly', '2')).toBe(false);
    expect(sizeEditorReady('cleaning', 1, null, '2')).toBe(false);
    expect(sizeEditorReady('cleaning', 1, 'weekly', '')).toBe(false);
    expect(sizeEditorReady('cleaning', 1, 'weekly', '2')).toBe(true);
  });
  it('requires lawn size and frequency, but no bathroom choice', () => {
    expect(sizeEditorReady('lawn', 2, null, '')).toBe(false);
    expect(sizeEditorReady('lawn', 2, 'biweekly', '')).toBe(true);
  });
  it('never requires a cadence for Shine Complete', () => {
    expect(sizeEditorReady('detailing', null, null, '')).toBe(false);
    expect(sizeEditorReady('detailing', 3, null, '')).toBe(true);
    expect(SHINE_MONTHLY).toEqual({ 1: 149, 2: 179, 3: 239 });
  });
  it('requires every selected service before the stacked editor opens price', () => {
    const sizes = { cleaning: 2 as const, lawn: null, detailing: 3 as const };
    expect(firstMissingSizeService(['detailing', 'lawn', 'cleaning'], service => sizes[service], service => service === 'detailing' ? null : 'biweekly', '2')).toBe('lawn');
    expect(firstMissingSizeService(['cleaning', 'detailing'], service => sizes[service], service => service === 'detailing' ? null : 'biweekly', '2')).toBeNull();
    expect(firstMissingSizeService(['cleaning', 'lawn'], () => null, () => 'biweekly', '2')).toBe('cleaning');
  });
  it('accepts the default biweekly frequency once size is selected', () => {
    expect(firstMissingSizeService(['cleaning', 'lawn'], () => 1, () => 'biweekly', '1')).toBeNull();
  });
  it('preserves all five cleaning bands and bathroom size-up logic', () => {
    expect(CLEANING_BANDS.map(b => b.maxSqFt)).toEqual([1400, 2200, 3200, 4800, 7000]);
    expect(cleaningSizeFromRange(1, 2.5)).toBe(2);
    expect(cleaningSizeFromRange(5, 7)).toBe('quote');
    expect(sizeEditorReady('cleaning', 'quote', null, '')).toBe(true);
  });
  it('keeps lawns over 12000 square feet on the custom-quote path', () => {
    expect(LAWN_BANDS.map(b => b.maxSqFt)).toEqual([3000, 7000, 12000]);
    expect(sizeFromTurfSqFt(12000)).toBe(3);
    expect(sizeFromTurfSqFt(12001)).toBe('quote');
    expect(sizeEditorReady('lawn', 'quote', null, '')).toBe(true);
  });
});