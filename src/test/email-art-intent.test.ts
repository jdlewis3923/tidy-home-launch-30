import { describe, expect, it } from 'vitest';
import { PHOTO_BASE, EMAIL_PHOTOS, pickEmailArt, refreshEmailAssets, tidyEmailShell, visitEmailArt } from '../../supabase/functions/_shared/email-brand';

describe('email intent artwork', () => {
  it.each([
    ['Still open: Test needs help', 'support-20261018'],
    ['Meet the team', 'team-20261018'],
    ['Conoce a tu equipo', 'team-20261018'],
    ['Your cleaning payment failed', 'home'],
    ['Your lawn size is verified', 'lawn-front-20261212.jpg'],
    ['Your equipment proof photos', 'equipment-20261018'],
    ['Your badge photo needs a retake', 'photo'],
    ['Your visit is confirmed', 'cleaning.jpg'],
    ['Your visit review', 'community-20261208.jpg'],
    ['Your referral credit', 'street-20261212.jpg'],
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

  // Owner rule (11 Dec 2026): each email type has its own photo; no two emails in one member journey share a hero.
  const journey = (lawn: boolean) => [
    visitEmailArt().image, // reserved
    pickEmailArt('welcome email0 Welcome to Tidy, Maria!').image,
    pickEmailArt(`visit reminder email Your Tidy visit is tomorrow${lawn ? ' lawn care' : ''}`).image,
    pickEmailArt(`visit complete ${lawn ? 'lawn' : ''}`).image,
    pickEmailArt(`how was your visit${lawn ? ' lawn' : ''}`).image,
    pickEmailArt("referral email Know a neighbor who'd love Tidy?").image,
  ];
  it.each([[false], [true]])('the member journey never repeats a hero (lawn: %s)', (lawn) => {
    const heroes = journey(lawn);
    expect(new Set(heroes).size).toBe(heroes.length);
  });
  it('matches the photo to the subject: lawn emails show lawn, the reminder shows the front door', () => {
    expect(pickEmailArt('Your Tidy visit is tomorrow')).toBe(EMAIL_PHOTOS.frontDoor);
    expect(pickEmailArt('visit complete lawn')).toBe(EMAIL_PHOTOS.lawnBackyard);
    expect(pickEmailArt('how was your visit lawn')).toBe(EMAIL_PHOTOS.lawnPool);
    expect(pickEmailArt('how was your visit')).toBe(EMAIL_PHOTOS.bright);
    expect(pickEmailArt('Quick ask — how was your visit?')).toBe(EMAIL_PHOTOS.palms);
    expect(pickEmailArt('review A quick Google review?')).toBe(EMAIL_PHOTOS.palms);
    expect(pickEmailArt('Tu visita de Tidy es mañana')).toBe(EMAIL_PHOTOS.frontDoor);
    for (const key of ['lawn', 'lawnFront', 'lawnBackyard', 'lawnPool'] as const) expect(EMAIL_PHOTOS[key].image).toContain('%2Flawn');
  });
  it('gives a stored email the photo its own title names, and leaves a freshly rendered hero alone', () => {
    const stored = (title: string) => `<html lang="en"><title>${title}</title><img src="${PHOTO_BASE}cleaning.jpg" alt="A bright, clean living room"></html>`;
    expect(refreshEmailAssets(stored('Lawn Care complete. How did we do?'))).toContain('lawn-pool-20261212.jpg');
    expect(refreshEmailAssets(stored('Your Tidy visit is tomorrow'))).toContain('welcome-brand-v1.jpg');
    expect(refreshEmailAssets(stored("Maria, you're reserved"))).toContain(PHOTO_BASE + 'cleaning.jpg');
    const fresh = tidyEmailShell({ member: true, heading: 'How was your visit?', bodyHtml: '<p>Hi</p>', art: visitEmailArt() });
    expect(refreshEmailAssets(fresh)).toContain(PHOTO_BASE + 'cleaning.jpg');
  });
  it('uses Spanish alt text in Spanish emails', () => {
    expect(tidyEmailShell({ member: true, heading: '¿Cómo te fue la visita?', bodyHtml: '<p>Hola</p>', artTopic: 'how was your visit' })).toContain('alt="Una sala luminosa con un sofá blanco"');
  });
});