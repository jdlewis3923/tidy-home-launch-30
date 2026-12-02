import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { committedLoad, saturation, proCapacity, forecastLoad, dropExpectedReservations, triggerColor, fullDaysNeedingCover, per1000, parseWeekdays, DEFAULT_TRIGGER_CONFIG as C } from '@/lib/hiringTriggers';

describe('hiring triggers', () => {
  it('server copy matches', () => {
    expect(readFileSync('supabase/functions/_shared/hiring-triggers.ts', 'utf8')).toBe(readFileSync('src/lib/hiringTriggers.ts', 'utf8'));
  });
  it('cleaning Pro holds 25 homes regardless of days', () => {
    expect(proCapacity('cleaning', [1, 2, 3, 4, 5], C).total).toBe(25);
    expect(proCapacity('cleaning', [1, 2, 3, 4, 5], C).byDay[1]).toBe(5);
  });
  it('lawn/car capacity = declared days x visits per day', () => {
    expect(proCapacity('lawn', [1, 3], { ...C, lawn_visits_per_day: 8 }).total).toBe(16);
    expect(proCapacity('car', [6], { ...C, car_visits_per_day: 6 }).byDay[6]).toBe(6);
    expect(proCapacity('lawn', [], C).total).toBe(0);
  });
  it('committed load counts reservations at half', () => {
    expect(committedLoad(10, 6)).toBe(13);
  });
  it('saturation with zero capacity is infinite only when there is load', () => {
    expect(saturation(5, 0)).toBe(Infinity);
    expect(saturation(0, 0)).toBe(0);
    expect(saturation(15, 25)).toBe(0.6);
  });
  it('forecast = load + 7-day pace x 26/7 + drop remainder', () => {
    // 7 reservations last week -> +26; drop 7 days old with 7 reservations -> 1/day x 14 remaining = 14
    expect(forecastLoad(10, 7, [{ doors: 1000, daysSinceDrop: 7, reservations: 7 }])).toBe(50);
  });
  it('drops older than 21 days add nothing', () => {
    expect(dropExpectedReservations({ doors: 1000, daysSinceDrop: 21, reservations: 30 })).toBe(0);
  });
  it('colour thresholds: 60 yellow, 85 orange, current 100 red', () => {
    expect(triggerColor(0.59, 0.2)).toBe('green');
    expect(triggerColor(0.6, 0.2)).toBe('yellow');
    expect(triggerColor(0.85, 0.5)).toBe('orange');
    expect(triggerColor(0.5, 1)).toBe('red');
  });
  it('a full day while others are open needs the next Pro to cover it', () => {
    expect(fullDaysNeedingCover({ 1: 5, 2: 1 }, { 1: 5, 2: 5 })).toEqual([1]);
    expect(fullDaysNeedingCover({ 1: 5, 2: 5 }, { 1: 5, 2: 5 })).toEqual([]);
  });
  it('per 1,000 doors and weekday parsing', () => {
    expect(per1000(12, 2000)).toBe(6);
    expect(per1000(3, 0)).toBeNull();
    expect(parseWeekdays(['Monday', 'sat', 'Sunday', 3])).toEqual([1, 3, 6]);
  });
});
