import { describe, expect, it } from 'vitest';
import { PHOTO_BASE, pickEmailArt, refreshEmailAssets } from '../../supabase/functions/_shared/email-brand';

describe('email intent artwork', () => {
  it.each([
    ['Still open: Test needs help', 'support-20261018'],
    ['Meet the team', 'team-20261018'],
    ['Conoce a tu equipo', 'team-20261018'],
    ['Your cleaning payment failed', 'home'],
    ['Your lawn size is verified', 'lawn'],
    ['Your equipment proof photos', 'equipment-20261018'],
    ['Your badge photo needs a retake', 'photo'],
    ['Your visit is confirmed', 'cleaning.jpg'],
    ['Your visit review', 'community'],
    ['Your referral credit', 'community'],
    ['Your background check from Tidy', 'verify'],
    ['Your contractor agreement', 'contract'],
    ['Your weekly KPI digest', 'report'],
    ['Your Car Care plan', 'car'],
    ['Your Tidy price', 'home'],
    ['One schedule. One bill.', 'home'],
    ['A founding spot opened', 'community'],
    ['res started email', 'home'],
  ])('%s has congruent artwork', (topic, filename) => {
    expect(pickEmailArt(topic).image).toContain(`email%2Freal%2F${filename.endsWith('.jpg') ? filename : filename + '-brand-v1.jpg'}`);
  });
  it('never uses the card photo, which showed a card network logo, and swaps it out of stored emails', () => {
    for (const topic of ['Your payment failed', 'Your receipt', 'Tu pago', 'Card expiring', 'Your invoice']) expect(pickEmailArt(topic).image).not.toContain('billing');
    const stored = `<html lang="en"><img src="${PHOTO_BASE}billing-brand-v1.jpg" alt="A payment card resting on a laptop"><img src="${PHOTO_BASE}billing.jpg" alt="Card"></html>`;
    const fresh = refreshEmailAssets(stored);
    expect(fresh).not.toContain('billing');
    expect(fresh.match(/home-brand-v1\.jpg" alt="A white home with palm trees under a blue sky"/g)).toHaveLength(2);
  });
});