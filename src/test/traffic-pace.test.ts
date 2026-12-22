import { describe, it, expect } from 'vitest';
import { adDayFraction, paceStatus, trafficPaceLines, mergePaceConfig, PACE_DEFAULTS } from '../../supabase/functions/_shared/traffic-pace';

describe('traffic pace', () => {
  it('ad day runs 6 AM to midnight ET', () => {
    expect(adDayFraction(5)).toBe(0);
    expect(adDayFraction(15)).toBe(0.5);
    expect(adDayFraction(21)).toBeCloseTo(0.8333, 3);
    expect(adDayFraction(24)).toBe(1);
  });
  it('status thresholds', () => {
    expect(paceStatus(10, 16)).toBe('BEHIND');
    expect(paceStatus(5, 16)).toBe('FAR BEHIND');
    expect(paceStatus(16, 16)).toBe('ON PACE');
    expect(paceStatus(30, 16)).toBe('AHEAD');
  });
  it('full day at $20: 16 visitors, 1 lead, 1 booking expected', () => {
    const r = trafficPaceLines('Yesterday', 1, { visitors: 10, leads: 1, bookings: 0, weekBookings: 1, weekDays: 2 });
    expect(r.expected.visitors).toBe(16);
    expect(r.expected.leads).toBe(1);
    expect(r.expected.bookings).toBe(1);
    expect(r.lines[1]).toContain('Site visitors: 10 · expected 16');
    expect(r.lines[1]).toContain('BEHIND');
    expect(r.red).toBe(false);
  });
  it('owner overrides merge, bad values ignored', () => {
    const c = mergePaceConfig({ daily_ad_budget: 40, cost_per_lead: 'x' });
    expect(c.daily_ad_budget).toBe(40);
    expect(c.cost_per_lead).toBe(PACE_DEFAULTS.cost_per_lead);
  });
});
