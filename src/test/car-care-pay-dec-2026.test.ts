import { describe, it, expect } from 'vitest';
import { CAR_DETAIL_ONCE_PRICES, CONTRACTOR_SHINE_PAY, SHINE_MONTHLY, SHINE_WASHES_PER_MONTH, contractorVisitPay } from '../lib/pricing-canon';

describe('Car Care Pro pay from 3 Dec 2026', () => {
  it('pays $22/$26/$34 per wash and $100/$115/$160 per full detail', () => {
    expect([1, 2, 3].map((s) => CONTRACTOR_SHINE_PAY[s as 1].maintenanceWash)).toEqual([22, 26, 34]);
    expect([1, 2, 3].map((s) => CONTRACTOR_SHINE_PAY[s as 1].fullDetail)).toEqual([100, 115, 160]);
  });
  it('2-wash Car Wash Add-On plans pay $44/$52/$68 a month', () => {
    expect([1, 2, 3].map((s) => CONTRACTOR_SHINE_PAY[s as 1].maintenanceWash * 2)).toEqual([44, 52, 68]);
  });
  it('Shine Wash pay (2 washes) and Full Detail pay are about half of the member price', () => {
    for (const s of [1, 2, 3] as const) {
      const monthly = SHINE_WASHES_PER_MONTH * CONTRACTOR_SHINE_PAY[s].maintenanceWash;
      expect(monthly / SHINE_MONTHLY[s]).toBeGreaterThan(0.48);
      expect(monthly / SHINE_MONTHLY[s]).toBeLessThan(0.52);
      expect(CONTRACTOR_SHINE_PAY[s].fullDetail / CAR_DETAIL_ONCE_PRICES[s]).toBeGreaterThan(0.48);
      expect(CONTRACTOR_SHINE_PAY[s].fullDetail / CAR_DETAIL_ONCE_PRICES[s]).toBeLessThan(0.52);
    }
  });
  it('Tier 2 adds 10%', () => {
    expect(contractorVisitPay({ service: 'detailing', size: 1, cadence: 'monthly', shineVisit: 'full_detail', tier: 2 })).toBe(110);
  });
});

import { redoPayCents } from '@/lib/redo-pay';
import { outcomeCents as carOutcome, teamBaseCents as carBase } from '../../supabase/functions/_shared/pro-pay-rules';
describe('car redo pay is 50% of the Dec 2026 rates', () => {
  const t = new Date('2026-12-04T16:00Z');
  it.each([[1, 1100, 5000], [2, 1300, 5750], [3, 1700, 8000]])('size %i: wash redo %i, detail redo %i', (size, wash, detail) => {
    expect(redoPayCents(carBase('detailing', size, 'maintenance_wash' as never), null, t)).toBe(wash);
    expect(carOutcome(carBase('detailing', size, 'full_detail' as never), 'redo')).toBe(detail);
  });
});
