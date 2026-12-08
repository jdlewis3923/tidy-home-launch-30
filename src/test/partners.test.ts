import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PARTNERS, partnerFor, heardFromSrc, hoodFor, partnerBanner } from '@/lib/partners';
describe('partner signs', () => {
  it('maps pt- src to partner with $50 credit', () => {
    expect(partnerFor('pt-liveblowdry')).toEqual({ key: 'pt-liveblowdry', name: 'Live Blow Dry', creditCents: 5000 });
    expect(partnerFor('pt-unknown')).toBeNull();
    expect(partnerFor('meta')).toBeNull();
  });
  it('maps all 15 approved partner signs', () => {
    expect(Object.keys(PARTNERS)).toEqual([
      'pt-liveblowdry', 'pt-usdryclean', 'pt-toothfairy', 'pt-evolutionortho',
      'pt-woofgangpinecrest', 'pt-scenthoundpinecrest', 'pt-ocaquatics',
      'pt-kendallswim', 'pt-victoryelite', 'pt-easycleaners', 'pt-kendallpeds',
      'pt-americanpeds', 'pt-woofgangkendall', 'pt-britishswim', 'pt-littleswimmers',
    ]);
  });
  it('derives heard_from from src', () => {
    expect(heardFromSrc('hanger-33186')).toBe('door_hanger');
    expect(heardFromSrc('meta')).toBe('facebook_instagram');
    expect(heardFromSrc('map')).toBe('google');
    for (const src of ['home', 'cleaning-page', 'lawn-page', 'bundle-page']) expect(heardFromSrc(src)).toBe('other');
    expect(heardFromSrc('')).toBeNull();
    expect(heardFromSrc('facebook')).toBe('facebook_instagram');
    expect(heardFromSrc('fbg-pinecrest')).toBe('facebook_instagram');
    expect(heardFromSrc('google')).toBe('google');
    expect(heardFromSrc('pt-usdryclean')).toBe('referral');
    expect(heardFromSrc('')).toBeNull();
  });
  it('uses the approved bilingual partner credit wording', () => {
    expect(partnerBanner('Live Blow Dry', false)).toBe('Courtesy of Live Blow Dry: $50 member credit on your first month');
    expect(partnerBanner('Live Blow Dry', true)).toBe('Cortesía de Live Blow Dry: $50 de crédito en tu primer mes');
  });
  it('names neighborhoods', () => { expect(hoodFor('33156')).toBe('Pinecrest'); expect(hoodFor('33186')).toBe('Kendall West'); expect(hoodFor('33183')).toBe('Kendall'); });
  it('server copy matches', () => {
    expect(readFileSync('supabase/functions/_shared/partners.ts', 'utf8')).toBe(readFileSync('src/lib/partners.ts', 'utf8'));
  });
});

describe("source attribution for Nextdoor and referral links", () => {
  it("maps nd-* to Nextdoor and refer links to referral", async () => {
    const { heardFromSrc } = await import("@/lib/partners");
    expect(heardFromSrc("nd-pinecrest")).toBe("nextdoor");
    expect(heardFromSrc("refer")).toBe("referral");
    expect(heardFromSrc("hanger-front")).toBe("door_hanger");
  });
});
