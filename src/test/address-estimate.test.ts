import { describe, expect, it } from 'vitest';
import { bathOption, cleaningRangeFromSqFt, lawnSizeFromTurf, toEstimate, withTurfCheck } from '@/lib/addressEstimate';

describe('address-first sizing', () => {
  it('living sq ft picks the cleaning band', () => {
    expect(cleaningRangeFromSqFt(1400)).toBe(1);
    expect(cleaningRangeFromSqFt(1850)).toBe(2);
    expect(cleaningRangeFromSqFt(3200)).toBe(3);
    expect(cleaningRangeFromSqFt(7001)).toBe('quote');
    expect(cleaningRangeFromSqFt(null)).toBeNull();
  });
  it('turf sq ft picks the lawn band', () => {
    expect(lawnSizeFromTurf(3000)).toBe(1);
    expect(lawnSizeFromTurf(3001)).toBe(2);
    expect(lawnSizeFromTurf(12001)).toBe('quote');
  });
  it('county baths round up to a bathroom choice', () => {
    expect(bathOption(2)).toBe('2');
    expect(bathOption(2.5)).toBe('2.5');
    expect(bathOption(4.5)).toBe('5');
    expect(bathOption(9)).toBe('7');
  });
  it('keeps the source with the estimate and ignores misses', () => {
    const e = toEstimate({ ok: true, found: true, exact: true, confidence: 0.85, living_sqft: 1850, baths: 2, turf_sqft: 4200, lot_sqft: 7500, folio: '30' }, '1 SW 1 ST', '33186')!;
    expect(e).toMatchObject({ source: 'miami_dade_property_appraiser', cleaning_range: 2, cleaning_baths: '2', lawn_size: 2, street: '1 SW 1 ST' });
    expect(toEstimate({ ok: true, found: false }, 'x', '33186')).toBeNull();
  });
  it("quick yard check re-bands the lawn from the server's own options", () => {
    const e = toEstimate({ ok: true, found: true, exact: true, living_sqft: 1850, turf_sqft: 4000, turf_method: 'formula', turf_confidence: 0.6, turf_ask: true, turf_options: { mostly_grass: 4000, some_patio: 2800, mostly_patio: 1400 } }, '1 SW 1 ST', '33186')!;
    expect(e).toMatchObject({ lawn_size: 2, turf_ask: true, turf_method: 'formula' });
    expect(withTurfCheck(e, 'some_patio')).toMatchObject({ turf_sqft: 2800, lawn_size: 1, turf_check: 'some_patio' });
    expect(withTurfCheck(e, 'mostly_grass')).toMatchObject({ turf_sqft: 4000, lawn_size: 2 });
  });
});
