import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as browser from '../lib/pricing-canon';
import * as server from '../../supabase/functions/_shared/pricing-canon';
import { ADDON_CATALOG } from '../lib/addon-catalog';
import { CAR_CARD } from '../lib/foundingTrust';
import { priceLine, visitsPerMonth } from '../lib/priceDisplay';
import { carDetailingConfig } from '../pages/CarDetailing';
import { CAR_FROM } from '../lib/adFirstScreen';

/** Owner-approved car care lineup, final, 21 Dec 2026. */
describe('car care lineup (Dec 21 2026)', () => {
  it('Shine Wash is the only car plan: $89 / $105 / $135 a month for 2 washes', () => {
    for (const canon of [browser, server]) {
      expect(canon.SHINE_MONTHLY).toEqual({ 1: 89, 2: 105, 3: 135 });
      expect(canon.SHINE_WASHES_PER_MONTH).toBe(2);
      expect(canon.CAR_PLAN_CODE).toBe('shine_wash');
      expect(([1, 2, 3] as const).map((s) => canon.lookupKeyFor('detailing', s, 'monthly'))).toEqual(['car_wash_plan_sedan', 'car_wash_plan_suv', 'car_wash_plan_truck']);
      for (const s of [1, 2, 3] as const) for (const c of ['monthly', 'biweekly', 'weekly'] as const) expect(canon.monthlyPrice('detailing', s, c)).toBe(canon.SHINE_MONTHLY[s]);
      expect(canon.visitsPerMonthFor('detailing', 'weekly')).toBe(2);
    }
    expect(CAR_FROM).toBe(89);
    expect(visitsPerMonth(null)).toBe(2);
    expect(priceLine(89, null)).toBe('$89/mo · 2 washes a month · about $45 per wash');
  });

  it('Full Detail, anytime is one-time: $199 / $229 / $319, with its own lookup keys', () => {
    for (const canon of [browser, server]) {
      expect(canon.CAR_DETAIL_ONCE_PRICES).toEqual({ 1: 199, 2: 229, 3: 319 });
      expect(canon.CAR_DETAIL_ONCE_LOOKUP_KEYS).toEqual({ 1: 'car_detail_once_sedan', 2: 'car_detail_once_suv', 3: 'car_detail_once_truck' });
      // One-time: never among the recurring plan prices.
      for (const k of Object.values(canon.CAR_DETAIL_ONCE_LOOKUP_KEYS)) expect(canon.ALL_RECURRING_LOOKUP_KEYS).not.toContain(k);
    }
  });

  it('Full Detail is never a free gift and never a plan add-on', () => {
    expect(browser.CAR_DETAIL_ONCE_GIFT_ELIGIBLE).toBe(false);
    expect(ADDON_CATALOG.some((a) => /full.?detail|car_detail_once/i.test(`${a.key} ${a.name} ${a.lookupKey}`))).toBe(false);
  });

  it('Pro pay rates are unchanged: wash 22/26/34, detail 100/115/160', () => {
    expect(([1, 2, 3] as const).map((s) => browser.CONTRACTOR_SHINE_PAY[s].maintenanceWash)).toEqual([22, 26, 34]);
    expect(([1, 2, 3] as const).map((s) => browser.CONTRACTOR_SHINE_PAY[s].fullDetail)).toEqual([100, 115, 160]);
    expect(browser.CAR_BUDGET_HOURS).toEqual({ wash: { 1: 0.6, 2: 0.75, 3: 1 }, detail: { 1: 3, 2: 3.5, 3: 4.5 } });
  });

  it('the Car Wash Add-On is unchanged', () => {
    expect(browser.CAR_WASH_PRICES).toEqual({ 1: { 1: 39, 2: 75 }, 2: { 1: 49, 2: 95 }, 3: { 1: 65, 2: 129 } });
  });

  it('Shine Complete is retired: its keys are never sold', () => {
    for (const k of browser.RETIRED_CAR_LOOKUP_KEYS) expect(browser.ALL_RECURRING_LOOKUP_KEYS).not.toContain(k);
  });

  it("carries the owner's wording on the car card", () => {
    expect(CAR_CARD.plan.en).toBe('Shine Wash — 2 washes a month, inside and out — from $89/mo');
    expect(CAR_CARD.plan.es).toBe('Lavado Shine — 2 lavados al mes, por dentro y por fuera — desde $89/mes');
    expect(CAR_CARD.detail.en).toBe('Need a full detail? Add one anytime from $199.');
    expect(CAR_CARD.detail.es).toBe('¿Necesitas un detallado completo? Agrégalo cuando quieras desde $199.');
    expect(browser.HEADLINE_PRICE_COPY).toContain('Car care from $89 a month.');
    expect(carDetailingConfig.plans.map((p) => p.priceValue)).toEqual([89, 105, 135]);
  });

  it('no customer-facing source names Shine Complete or prices car care at $149', () => {
    const roots = ['src/pages', 'src/components', 'src/lib', 'src/contexts', 'src/hooks', 'supabase/functions/_shared', 'supabase/functions/chat-assistant', 'supabase/functions/reservation-submit', 'public/social/blue/captions.json', 'scripts/social-conv/content.json', 'index.html'];
    const skip = /\.test\.|pricing-canon\.ts$|AGENTS\.md$|\.asset\.json$|\/admin\/|\/Admin|\/pro\//;
    const files: string[] = [];
    const walk = (p: string) => { const st = statSync(p); if (st.isDirectory()) for (const f of readdirSync(p)) walk(join(p, f)); else if (/\.(tsx?|json|html|css)$/.test(p) && !skip.test(p)) files.push(p); };
    for (const r of roots) walk(r);
    expect(files.length).toBeGreaterThan(200);
    const offenders: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      if (/Shine Complete/i.test(text)) offenders.push(`${f}: Shine Complete`);
      // "$149" next to car wording (Deep Clean Size 1 is also $149 and is allowed).
      if (/(car(ro)?\b|car care|cuidado del (auto|carro)|shine)[^\n$]{0,60}\$149|\$149[^\n$]{0,40}(car\b|car care|carro|wash|lavado)/i.test(text)) offenders.push(`${f}: $149 for car care`);
      if (/3 (maintenance )?washes (a|every) month|3 lavados( de mantenimiento)? al mes|full details? (a|every) year|detallados completos al año/i.test(text)) offenders.push(`${f}: old plan contents`);
    }
    expect(offenders).toEqual([]);
  });
});
