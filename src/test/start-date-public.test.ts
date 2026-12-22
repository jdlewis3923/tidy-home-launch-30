import { describe, it, expect } from 'vitest';
import { startsLine, publicLaunchDate, START_PENDING_LINE, CAR_OPENS_LINE, type LaunchConfig } from '@/lib/launch';
import { renderTemplate } from '@/lib/socialPlanner';

const dates = { cleaning: { first_visit_date: '2026-12-14', conversion_date: '2026-12-07' }, lawn: { first_visit_date: '2026-12-14' }, car: { first_visit_date: null } } as unknown as LaunchConfig;
const hidden = { ...dates, global: { start_date_public: false } } as LaunchConfig;

describe('exact start dates stay internal until the owner makes them public', () => {
  it('shows the non-committal line, never a date, while the flag is off', () => {
    expect(startsLine(hidden, 'en', ['cleaning'], 'long', true)).toBe('Now booking. Tidy Customer Care confirms your first visit day');
    expect(startsLine(hidden, 'es', ['lawn'])).toBe('Ya estamos reservando. Tidy Customer Care confirma el día de tu primera visita');
    expect(START_PENDING_LINE.en).not.toMatch(/\d/);
    expect(startsLine(dates, 'en')).not.toMatch(/December \d/);
    expect(publicLaunchDate(hidden, '2026-12-07')).toBe('');
  });
  it('gives car-only customers the same line', () => {
    expect(startsLine(hidden, 'en', ['detailing'])).toBe('Now booking. Tidy Customer Care confirms your first visit day');
    expect(CAR_OPENS_LINE.en).toBeTruthy();
  });
  it('the start line names no date even when the flag is on (Book now, Dec 21 2026)', () => {
    const shown = { ...dates, global: { start_date_public: true } } as LaunchConfig;
    expect(startsLine(shown, 'en', ['cleaning'], 'long', true)).not.toMatch(/December|\d/);
  });
  it('social captions never render a launch date while hidden', () => {
    const a = { launch: '2026-12-14', conversion: '2026-12-07', carLaunch: null, hangerDrop1: null, datesPublic: false };
    expect(renderTemplate('First visits begin {LAUNCH}.', a, '2026-12-05')).toBe('First visits begin soon.');
  });
});
