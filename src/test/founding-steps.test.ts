import { describe, expect, it } from 'vitest';
import { FOUNDING_STEPS, furthestOpenStep, canOpenStep, stepHash } from '@/lib/foundingSteps';

const all = { zip: true, services: true, sizes: true, price: true };

describe('Founding step navigation rules', () => {
  it('keeps future steps locked until the earlier step is valid', () => {
    expect(furthestOpenStep({ ...all, zip: false })).toBe(0);
    expect(furthestOpenStep({ ...all, services: false })).toBe(1);
    expect(furthestOpenStep({ ...all, sizes: false })).toBe(2);
    expect(furthestOpenStep(all)).toBe(FOUNDING_STEPS.length - 1);
  });
  it('lets a visitor on Reserve jump straight back to any completed step', () => {
    const furthest = furthestOpenStep(all);
    expect([0, 1, 2, 3].map(i => canOpenStep(i, 4, furthest))).toEqual([true, true, true, true]);
  });
  it('after a change on an earlier step, locks the steps past the unfinished one', () => {
    // Jumped back to Services and added a service that has no size yet.
    const furthest = furthestOpenStep({ ...all, sizes: false, price: false });
    expect(canOpenStep(2, 1, furthest)).toBe(true);
    expect(canOpenStep(3, 1, furthest)).toBe(false);
    expect(canOpenStep(4, 1, furthest)).toBe(false);
  });
  it('never treats the current step as a jump', () => {
    expect(canOpenStep(2, 2, 4)).toBe(false);
  });
  it('marks each step in the address', () => {
    expect(FOUNDING_STEPS.map((_, i) => stepHash(i))).toEqual(['', '#step-services', '#step-sizes', '#step-price', '#step-reserve']);
  });
});
