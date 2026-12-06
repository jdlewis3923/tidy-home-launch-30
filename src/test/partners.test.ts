import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { partnerFor, heardFromSrc, hoodFor } from '@/lib/partners';
describe('partner signs', () => {
  it('maps pt- src to partner with $50 credit', () => {
    expect(partnerFor('pt-liveblowdry')).toEqual({ key: 'pt-liveblowdry', name: 'Live Blow Dry', creditCents: 5000 });
    expect(partnerFor('pt-unknown')).toBeNull();
    expect(partnerFor('meta')).toBeNull();
  });
  it('derives heard_from from src', () => {
    expect(heardFromSrc('hanger-33186')).toBe('door_hanger');
    expect(heardFromSrc('meta')).toBe('facebook_instagram');
    expect(heardFromSrc('facebook')).toBe('facebook_instagram');
    expect(heardFromSrc('google')).toBe('google');
    expect(heardFromSrc('pt-usdryclean')).toBe('referral');
    expect(heardFromSrc('')).toBeNull();
  });
  it('names neighborhoods', () => { expect(hoodFor('33156')).toBe('Pinecrest'); expect(hoodFor('33186')).toBe('Kendall West'); expect(hoodFor('33183')).toBe('Kendall'); });
  it('server copy matches', () => {
    expect(readFileSync('supabase/functions/_shared/partners.ts', 'utf8')).toBe(readFileSync('src/lib/partners.ts', 'utf8'));
  });
});
