import { describe, it, expect } from 'vitest';
import { renderV3, V3_BUTTONS, type V3Kind } from '../../supabase/functions/_shared/email-v3-kinds';
import { tidyEmailV2, tidyEmailShell, ensureTidyEmailBranding, brandHostedTemplate, refreshEmailAssets, emailButton } from '../../supabase/functions/_shared/email-brand';
import { renderLifecycleEmail } from '../../supabase/functions/_shared/lifecycle-email';
import { foundingConfirmEmail } from '../../supabase/functions/_shared/reservation-emails';
import type { LaunchConfig } from '../../supabase/functions/_shared/launch';

const KINDS: V3Kind[] = ['00','01','02a','02b','03','04','05','06','07','08a','08b','08c','09','10','11a','11b','12','13','14','15a','15b','15c','15d','15e','15f','16a','16b','16c','17a','17b','17c','17d','17e','17f','18a','18b'];

describe('owner email mockups V3 (Dec 22 2026)', () => {
  it.each(KINDS.flatMap((k) => (['en', 'es'] as const).map((l) => [k, l] as const)))('renders %s in %s on the 420px V3 card', (k, l) => {
    const { html, subject } = renderV3(k, l, { first: 'Maria' });
    expect(subject.length).toBeGreaterThan(3);
    expect(html).toContain('data-tidy-email-v3=');
    expect(html).toContain(`lang="${l}"`);
    expect(html).toContain('email/v3/header.png');
    expect(html).toContain('width="420"');
    expect(html).not.toContain('undefined');
  });
  it('passes a V3 email byte-for-byte through every branding transform', () => {
    const { html } = renderV3('07', 'en', { first: 'Maria' });
    expect(ensureTidyEmailBranding(html)).toBe(html);
    expect(refreshEmailAssets(html)).toBe(html);
    expect(brandHostedTemplate(html, 'x').changed).toBe(false);
  });
  it('frames every generic email in V3 and keeps merge fields', () => {
    const html = tidyEmailShell({ heading: 'Hello', bodyHtml: '<p>Hi {{ params.first_name | default:"neighbor" }}</p>', ctaUrl: 'https://jointidy.co/account', ctaLabel: 'Open my account' });
    expect(html).toContain('data-tidy-email-v3=');
    expect(html).toContain('{{ params.first_name | default:"neighbor" }}');
    expect(tidyEmailV2({ lang: 'es', heading: 'Tu plan', bodyHtml: '<p>Hola</p>' })).toContain('lang="es"');
  });
  it('draws every mockup button label as its own image', () => {
    for (const l of ['en', 'es'] as const) for (const label of V3_BUTTONS[l]) expect(emailButton('https://jointidy.co/account', label)).toMatch(/btn-(en|es)-[a-z0-9-]+\.png/);
  });
  it('sends the reservation confirmation as mockup 01 with live plan and price', () => {
    const cfg = { lawn: { first_visit_date: '2026-12-14', conversion_date: '2026-11-30' } } as LaunchConfig;
    const row = { first_name: 'Maria', lang: 'en', founding: true, monthly_cents: 19900, custom_quote: false, preferred_day: 'Wednesday', preferred_time: 'morning', zip: '33156', gift_addons: [], lines: [{ service: 'cleaning', size: 2, cadence: 'monthly', monthly: 139 }, { service: 'lawn', size: 1, cadence: 'monthly', monthly: 60 }] } as never;
    const { html } = foundingConfirmEmail(row, cfg);
    expect(html).toContain('hero-01-en.jpg');
    expect(html).toContain('Home + lawn');
    expect(html).toContain('$199');
  });
  it('maps a lifecycle key to its mockup', () => {
    const { html } = renderLifecycleEmail({ rawBody: '<p>x</p>', rawSubject: 'Your visit', tokens: { first: 'Maria', visit_date: '2027-01-12', time_window: '10 AM – 2 PM', service: 'House Cleaning' }, templateKey: 'visit_reminder_email', lang: 'en' } as never);
    expect(html).toContain('data-tidy-email-v3=');
    expect(html).toContain('hero-07-en.jpg');
  });
});
