import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { isGsm, smsSegments, toGsm } from '../../supabase/functions/_shared/gsm';

describe('customer texts are GSM-7', () => {
  it('swaps dashes, curly quotes and ellipses', () => {
    expect(toGsm('You’re reserved — nothing to pay… “now” · ok')).toBe('You\'re reserved - nothing to pay... "now" - ok');
  });
  it('keeps é ñ ¿ ¡ and drops the accent only on á í ó ú', () => {
    const out = toGsm('¿Algo no quedó bien? Tu lugar está reservado, señor José. ¡Día!');
    expect(out).toBe('¿Algo no quedo bien? Tu lugar esta reservado, señor José. ¡Dia!');
    expect(isGsm(out)).toBe(true);
  });
  it('the reservation confirmation bills 2 segments instead of 4', () => {
    const before = "Tidy: Maria, you're reserved — nothing to pay now. We'll confirm your Pro, day and first visit before anything is charged. Questions: (786) 829-1141 Give $50, get $50 — share your link: jointidy.co/refer?ref=TIDY-AB12CD";
    expect(smsSegments(before)).toMatchObject({ encoding: 'UCS-2', segments: 4 });
    expect(smsSegments(toGsm(before))).toMatchObject({ encoding: 'GSM-7', segments: 2 });
  });
  it('the reservation template source has no long dash', () => {
    const src = readFileSync('supabase/functions/_shared/reservation-emails.ts', 'utf8');
    const sms = src.slice(src.indexOf('export const referralLine'), src.indexOf('The convert invite'));
    expect(sms).not.toMatch(/[—’…]/);
  });
  it('price wording mirror matches the browser copy', () => {
    const strip = (s: string) => s.slice(s.indexOf('export type DisplayCadence'));
    expect(strip(readFileSync('supabase/functions/_shared/price-display.ts', 'utf8'))).toBe(strip(readFileSync('src/lib/priceDisplay.ts', 'utf8')));
  });
});
