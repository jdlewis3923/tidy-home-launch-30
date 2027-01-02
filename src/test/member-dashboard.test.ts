import { describe, expect, it } from 'vitest';
import { toMdVisit, scheduleFacts, planDetail, greeting, FROM, cadenceLabel } from '@/components/member-dashboard/md-model';
import { CLEANING_MONTHLY, BILLED_MONTHLY, SHINE_MONTHLY } from '@/lib/pricing-canon';

const v = (id: string, d: string, status: string, extra: Record<string, unknown> = {}) => toMdVisit({ id, visit_date: d, service: 'cleaning', status, ...extra })!;

describe('member dashboard model', () => {
  it('maps statuses, moves and car-wash jobs', () => {
    expect(v('a', '2027-04-02', 'complete').status).toBe('complete');
    expect(v('b', '2027-04-16', 'scheduled', { moved_from_date: '2027-04-14' }).status).toBe('rescheduled');
    expect(v('c', '2027-04-16', 'scheduled', { moved_from_date: '2027-04-16' }).status).toBe('scheduled');
    expect(v('d', '2027-04-16', 'cancelled').status).toBe('canceled');
    expect(toMdVisit({ id: 'e', visit_date: '2027-04-16', service: 'cleaning', visit_kind: 'car_wash', status: 'scheduled' })!.service).toBe('detailing');
    expect(toMdVisit({ id: 'f', visit_date: null, service: 'lawn', status: 'scheduled' })).toBeNull();
  });
  it('picks next (with every same-day visit) and last completed', () => {
    const list = [v('a', '2027-04-02', 'complete'), v('b', '2027-04-16', 'scheduled'), toMdVisit({ id: 'c', visit_date: '2027-04-16', service: 'lawn', status: 'scheduled' })!, v('d', '2027-04-12', 'skipped'), v('e', '2027-04-30', 'scheduled')];
    const f = scheduleFacts(list, '2027-04-09');
    expect(f.next?.date).toBe('2027-04-16');
    expect(f.sameDay.map((x) => x.id).sort()).toEqual(['b', 'c']);
    expect(f.last?.id).toBe('a');
    expect(f.upcoming).toHaveLength(3);
    expect(scheduleFacts([], '2027-04-09')).toMatchObject({ next: null, last: null });
  });
  it('starting prices come only from the pricing canon', () => {
    expect(FROM.cleaning.cents).toBe(CLEANING_MONTHLY[1].monthly * 100);
    expect(FROM.lawn.cents).toBe(BILLED_MONTHLY.lawn[1].monthly * 100);
    expect(FROM.detailing.cents).toBe(SHINE_MONTHLY[1] * 100);
  });
  it('plan details and greetings read as the mockups, EN and ES', () => {
    expect(planDetail('cleaning', { size: 2, cadence: 'biweekly' }, false)).toBe('Every 2 weeks · Size 2');
    expect(planDetail('lawn', { size: 1, cadence: 'monthly' }, true)).toBe('Mensual · Grama pequeña');
    expect(planDetail('detailing', { size: 1, cadence: null }, false)).toBe('2 washes/mo · Sedan / coupe');
    expect(cadenceLabel('weekly', true)).toBe('Semanal');
    const morning = new Date(2027, 3, 9, 9);
    expect(greeting(morning, false, 'Alex Moore', false)).toBe('Good morning, Alex.');
    expect(greeting(morning, true, 'Alex', true)).toBe('Hola, Alex.');
    expect(greeting(new Date(2027, 3, 9, 20), false, '', false)).toBe('Good evening.');
  });
});
