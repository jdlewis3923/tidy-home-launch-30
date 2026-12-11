import { describe, it, expect } from 'vitest';
import { tidyEmailV2, tidyEmailShell, emailButton, refreshEmailAssets, PHOTO_BASE, EMAIL_ICON_BASE } from '../../supabase/functions/_shared/email-brand';
import { emailImageButton, EMAIL_ASSET_BASE } from '../../supabase/functions/_shared/email-v2-layout';
import { renderLifecycleEmail } from '../../supabase/functions/_shared/lifecycle-email';
import labels from '../../scripts/email-assets/labels.json';

const yellowCss = /(?:color|background(?:-color)?)\s*:\s*#(?:F5C400|F5C518|FBD24A|FFCC00|FCCC00)|bgcolor="#(?:F5C400|F5C518|FBD24A|FFCC00|FCCC00)"/i;

describe('member emails share the approved dark-mode-safe pieces', () => {
  it.each([...labels.en, ...labels.es])('draws the "%s" button as a hosted image', (label) => {
    const html = emailButton('https://jointidy.co/x', label);
    expect(html).toContain('data-tidy-button="1"');
    expect(html).toContain(`alt="${label}"`);
    expect(html).not.toMatch(yellowCss);
  });
  it('matches a label with an arrow or different case to its image', () => {
    expect(emailImageButton('https://jointidy.co', 'Rate your visit &rarr;')).toContain(EMAIL_ASSET_BASE + 'btn-x-rate-your-visit.png');
    expect(emailImageButton('https://jointidy.co', 'Escribir una reseña')).toContain('btn-x-escribir-una-resena.png');
  });
  it('gives an unlisted label one solid yellow cell with navy text', () => {
    const html = emailButton('https://jointidy.co', 'Add {{ params.suggested_service }}');
    expect(html).toContain('bgcolor="#F5C518"');
    expect(html).toContain('background-color:#F5C518');
    expect(html).toContain('color:#0B1F3A');
    expect(html).not.toMatch(/rgba|gradient|opacity/);
  });
  it.each(['en', 'es'] as const)('uses images for the tagline and footer links in %s, with no yellow text', (lang) => {
    const html = tidyEmailV2({ lang, heading: 'Your plan', bodyHtml: '<p>Hello</p>', ctaUrl: 'https://jointidy.co/account', ctaLabel: lang === 'es' ? 'Abrir mi cuenta' : 'Open my account' });
    expect(html).toContain(`tagline-${lang}-20261211.png`);
    expect(html).toContain(`alt="${lang === 'es' ? 'Más vida. Menos tareas.' : 'More life. Less chores.'}"`);
    expect(html).toContain('footer-phone-20261211.png');
    expect(html).toContain('footer-site-20261211.png');
    expect(html).toContain('href="tel:');
    expect(html).not.toContain('>Less chores.<');
    expect(html.replace(/<style>[\s\S]*?<\/style>/, '')).not.toMatch(yellowCss);
  });
  it('turns lists into a one-per-line checklist only in member emails', () => {
    const body = '<ul><li>Kitchen</li><li>Bathrooms</li></ul>';
    const member = tidyEmailShell({ member: true, heading: 'Your plan includes', bodyHtml: body });
    expect(member).toContain('data-tidy-checklist="1"');
    expect(member.match(new RegExp(EMAIL_ICON_BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 'check\\.png', 'g'))).toHaveLength(2);
    expect(member).not.toContain('<ul');
    expect(tidyEmailShell({ heading: 'Owner report', bodyHtml: body })).toContain('<ul>');
    const not = tidyEmailShell({ member: true, heading: 'Your plan includes', bodyHtml: '<ul data-list="not_included"><li style="list-style:none">Group</li><li>Laundry</li></ul>' });
    expect(not).toContain('&bull;');
    expect(not).not.toContain('check.png');
  });
  it('keeps an English confirmation or reservation email in English', () => {
    const html = tidyEmailShell({ member: true, heading: 'Your plan includes', eyebrow: 'Confirmation', bodyHtml: '<p>Hello</p>' });
    expect(html).toContain('tagline-en-20261211.png');
    expect(html).not.toContain('contract');
    expect(tidyEmailShell({ heading: 'Please review your size and price', eyebrow: 'Your reservation', bodyHtml: '' })).toContain('<html lang="en"');
    expect(tidyEmailShell({ heading: 'Tu plan incluye', eyebrow: 'Confirmación', bodyHtml: '' })).toContain('<html lang="es"');
  });
  it('adds the credited service photo only when the copy names a service the hero does not show', () => {
    const lawn = tidyEmailShell({ member: true, heading: 'Your account', bodyHtml: '<p>Your lawn size is confirmed.</p>', art: { image: PHOTO_BASE + 'home-brand-v1.jpg', label: 'Home', alt: 'A home' } });
    expect(lawn).toContain(PHOTO_BASE + 'includes-lawn-20261211.jpg');
    const visit = tidyEmailShell({ member: true, heading: 'How was your visit?', bodyHtml: '<p>Your cleaning is done.</p>', artTopic: 'your visit' });
    expect(visit).toContain(PHOTO_BASE + 'cleaning.jpg');
    expect(visit).not.toContain('includes-cleaning');
    expect(tidyEmailShell({ heading: 'Pro update', bodyHtml: '<p>Your lawn route.</p>', art: { image: PHOTO_BASE + 'home-brand-v1.jpg', label: 'Home', alt: 'A home' } })).not.toContain('includes-lawn');
  });
  it('renders a stored lifecycle template with an image button', () => {
    const { html } = renderLifecycleEmail({ rawBody: '<h1>Your price is saved</h1><p>Hi {first}</p><p><a href="https://jointidy.co/founding">Reserve now</a></p>', rawSubject: 'Your price', tokens: { first: 'Maria' }, templateKey: 'price_seen_email0', lang: 'en' });
    expect(html).toContain('btn-x-reserve-now.png');
    expect(html).toContain('Hi Maria');
  });
});

describe('stored emails are brought up to the current design', () => {
  const legacy = `<!doctype html>
<html lang="en" data-tidy-designed="reservation-v2">
<head><title>{{ params.service_type }} complete</title></head>
<body style="margin:0;background:#F1F4F9">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">{{ params.service_type | default:"Your visit" }} complete</div>
<table><tr><td>
<!-- Header -->
<tr><td><img src="https://example.com/tidy-logo-email.png"><span style="color:#F5C518">Less chores.</span></td></tr>
<tr><td class="pad" style="padding:28px 28px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="stack v2-content" valign="top" style="color:#1F2937"><h1 style="color:#0B1F3A">Hi {{ contact.FIRSTNAME }}</h1><table width="560"><tr><td><img src="https://raw.githubusercontent.com/jdlewis3923/tidy-home-launch-30/main/icon-headset.png" width="30"></td></tr></table></td></tr></table></td></tr>
<tr><td align="center" style="padding:24px 28px 26px"><table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 0"><tr><td bgcolor="#FFCC00" style="background:#FFCC00;border-radius:6px"><a href="https://jointidy.co/rate" style="display:inline-block;padding:16px 32px;color:#0B1F3A">Leave a quick rating &rarr;</a></td></tr></table></td></tr>
<!-- Footer -->
<tr><td>Tidy Home Concierge LLC</td></tr>
</table></body></html>`;
  it('rebuilds an earlier light email in the dark frame and keeps every merge field', () => {
    const html = refreshEmailAssets(legacy);
    expect(html).toContain('data-tidy-dark=');
    expect(html).toContain('data-tidy-lockup="1"');
    for (const token of ['{{ params.service_type }}', '{{ params.service_type | default:"Your visit" }}', '{{ contact.FIRSTNAME }}']) expect(html).toContain(token);
    expect(html).toContain('btn-x-leave-a-quick-rating.png');
    expect(html).toContain('href="https://jointidy.co/rate"');
    expect(html).toContain(EMAIL_ICON_BASE + 'headset.png');
    expect(html).not.toContain('raw.githubusercontent.com');
    expect(html).not.toContain('width="560"');
    expect(html.replace(/<style>[\s\S]*?<\/style>/, '')).not.toMatch(yellowCss);
    expect(refreshEmailAssets(html)).toBe(html);
  });
  it('upgrades the tagline, footer links and table buttons of an earlier dark email', () => {
    const now = tidyEmailV2({ lang: 'es', heading: 'Tu plan', bodyHtml: '<p>Hola</p>', ctaUrl: 'https://jointidy.co/account', ctaLabel: 'Abrir mi cuenta' });
    const old = now
      .replace(/<tr><td class="pad" style="padding:16px 28px;font-size:0;line-height:0"><img data-tidy-tagline[^>]*><\/td><\/tr>/, '<tr><td class="pad" style="padding:16px 28px"><span class="f" style="font:900 22px/1.1 Montserrat,Arial,sans-serif;color:#FFFFFF;text-transform:uppercase">Más vida.</span> <span class="f" style="font:900 22px/1.1 Montserrat,Arial,sans-serif;color:#F5C400;text-transform:uppercase">Menos tareas.</span></td></tr>')
      .replace(/<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0"><tr><td align="center"><a href="https:\/\/jointidy\.co\/account"[\s\S]*?<\/a><\/td><\/tr><\/table>/, '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0"><tr><td align="center" bgcolor="#F5C400" style="background:#F5C400;border-radius:12px"><a href="https://jointidy.co/account" style="display:block;padding:20px 24px;font:900 20px Montserrat,Arial,sans-serif;color:#06122A;text-decoration:none;text-transform:uppercase;letter-spacing:0.3px">Abrir mi cuenta &rarr;</a></td></tr></table>');
    expect(old).not.toBe(now);
    expect(old).toContain('color:#F5C400');
    expect(refreshEmailAssets(old)).toBe(now);
  });
});
