import { describe, it, expect } from 'vitest';
import { startsLine, publicLaunchDate, START_PENDING_LINE, CAR_OPENS_LINE, type LaunchConfig } from '@/lib/launch';
import { renderTemplate } from '@/lib/socialPlanner';

const dates = { cleaning: { first_visit_date: '2026-12-14', conversion_date: '2026-12-07' }, lawn: { first_visit_date: '2026-12-14' }, car: { first_visit_date: null } } as unknown as LaunchConfig;
const hidden = { ...dates, global: { start_date_public: false } } as LaunchConfig;

describe('exact start dates stay internal until the owner makes them public', () => {
  it('shows the non-committal line, never a date, while the flag is off', () => {
    expect(startsLine(hidden, 'en', ['cleaning'], 'long', true)).toBe(START_PENDING_LINE.en);
    expect(startsLine(hidden, 'es', ['lawn'])).toBe(START_PENDING_LINE.es);
    expect(startsLine(dates, 'en')).not.toMatch(/December \d/);
    expect(publicLaunchDate(hidden, '2026-12-07')).toBe('');
  });
  it('keeps the car care opens-on-demand line for car-only customers', () => {
    expect(startsLine(hidden, 'en', ['detailing'])).toBe(CAR_OPENS_LINE.en);
  });
  it('shows dates once the flag is on', () => {
    const shown = { ...dates, global: { start_date_public: true } } as LaunchConfig;
    expect(startsLine(shown, 'en', ['cleaning'], 'long', true)).toContain('December 14');
    expect(publicLaunchDate(shown, '2026-12-07')).toContain('December 7');
  });
  it('social captions never render a launch date while hidden', () => {
    const a = { launch: '2026-12-14', conversion: '2026-12-07', carLaunch: null, hangerDrop1: null, datesPublic: false };
    expect(renderTemplate('First visits begin {LAUNCH}.', a, '2026-12-05')).toBe('First visits begin this December.');
  });
});
