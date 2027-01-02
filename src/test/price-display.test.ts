import { describe, expect, it } from 'vitest';
import { perVisitPrice, priceLine, totalLine, visitsPerMonth } from '@/lib/priceDisplay';
import { buildFoundingLink, linkIsPriced, parseFoundingLink } from '@/lib/foundingLink';

describe('price wording', () => {
  it('per visit = monthly ÷ (visits per year ÷ 12)', () => {
    expect(perVisitPrice(82, 'biweekly')).toBeCloseTo(82 / (26 / 12));
    expect(perVisitPrice(456, 'weekly')).toBeCloseTo(456 / (52 / 12));
    expect(perVisitPrice(139, 'monthly')).toBe(139);
    expect(visitsPerMonth('weekly')).toBeCloseTo(4.333, 2);
  });
  it('reads "$82/mo · Every 2 weeks · about $38 per visit"', () => {
    expect(priceLine(82, 'biweekly')).toBe('$82/mo · Every 2 weeks · about $38 per visit');
    expect(priceLine(82, 'biweekly', true)).toBe('$82/mes · Cada 2 semanas · aprox. $38 por visita');
    expect(priceLine(139, 'monthly')).toBe('$139/mo · Once a month · $139 per visit');
  });
  it('total reads "$221/mo"', () => {
    expect(totalLine(221)).toBe('$221/mo');
    expect(totalLine(221, true)).toBe('$221/mes');
  });
});

describe('prefill links', () => {
  const zips = ['33156', '33183', '33186'];
  it('reads cadence and sizes from the example link', () => {
    const link = parseFoundingLink(new URLSearchParams('zip=33186&svc=c,l&cad=c:monthly,l:biweekly&cs=1&ls=1'), zips)!;
    expect(link).toMatchObject({ zip: '33186', services: ['cleaning', 'lawn'], cadence: { cleaning: 'monthly', lawn: 'biweekly' }, cleaningRange: 1, lawn: 1 });
    expect(linkIsPriced(link)).toBe(true);
  });
  it('is not priced when a size is missing, and rejects other ZIPs', () => {
    expect(linkIsPriced(parseFoundingLink(new URLSearchParams('zip=33186&svc=c,l&cs=1'), zips)!)).toBe(false);
    expect(parseFoundingLink(new URLSearchParams('zip=90210&svc=c'), zips)).toBeNull();
  });
  it('round-trips a built link', () => {
    const url = buildFoundingLink('https://jointidy.co', { zip: '33156', services: ['cleaning', 'lawn'], cadence: { cleaning: 'weekly', lawn: 'monthly' }, cleaningRange: 3, baths: '2.5', lawn: 2 }, 'quote');
    expect(url).toBe('https://jointidy.co/founding?zip=33156&svc=c,l&cad=c:weekly,l:monthly&cs=3&cb=2.5&ls=2&src=quote');
    const back = parseFoundingLink(new URL(url).searchParams, zips)!;
    expect(back).toMatchObject({ cleaningRange: 3, baths: '2.5', lawn: 2, cadence: { cleaning: 'weekly', lawn: 'monthly' } });
  });
});

describe('founding links carry custom-quote sizes and gift add-ons (owner rule Jan 1 2027)', () => {
  it('round-trips cs=quote, ls=quote and gifts', () => {
    const p = new URLSearchParams('zip=33156&svc=c,l&cs=quote&ls=quote&gifts=fridge_clean,hedge_trim&src=quote');
    const link = parseFoundingLink(p, ['33156'])!;
    expect(link.cleaningRange).toBe('quote');
    expect(link.lawn).toBe('quote');
    expect(link.gifts).toEqual(['fridge_clean', 'hedge_trim']);
    expect(linkIsPriced(link)).toBe(true);
    expect(buildFoundingLink('https://jointidy.co', link, 'quote')).toContain('gifts=fridge_clean,hedge_trim');
  });
});
