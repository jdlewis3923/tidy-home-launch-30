import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NUDGE_LINE, PRICE_STEP_LINE, nudgeKind, nudgeSms, referralUrl, shareMessage, smsShareHref, whatsappShareHref } from '@/lib/referralShare';
import { foundingConfirmEmail, reservationConfirmSms } from '../../supabase/functions/_shared/reservation-emails';
import { referralNudgeEmail } from '../../supabase/functions/_shared/referral-nudge-email';
import { isGsm } from '../../supabase/functions/_shared/gsm';
import type { LaunchConfig } from '../../supabase/functions/_shared/launch';

const body = (path: string) => readFileSync(path, 'utf8').split('\n').slice(1).join('\n');
const cfg = { lawn: { first_visit_date: '2026-12-14', conversion_date: '2026-11-30' } } as LaunchConfig;
const row = { first_name: 'Maria', lang: 'en', founding: true, monthly_cents: 4500, custom_quote: false, preferred_day: 'Wednesday', preferred_time: 'morning', zip: '33156', gift_addons: [], lines: [{ service: 'lawn', size: 1, cadence: 'monthly', monthly: 45 }] };
const EN = 'I just reserved my founding spot with Tidy (house, lawn and car care on one membership). Use my link and we each get $50: ';
const ES = 'Acabo de reservar mi lugar fundador con Tidy (casa, grama y carro en una sola membresía). Usa mi enlace y cada uno recibe $50: ';

describe('Referral push', () => {
  it('keeps the server copy identical to the browser copy', () => {
    expect(body('supabase/functions/_shared/referral-share.ts')).toBe(body('src/lib/referralShare.ts'));
  });
  it('uses the approved pre-filled message in both languages', () => {
    const url = referralUrl('TIDY-AB12C');
    expect(url).toBe('https://jointidy.co/refer?ref=TIDY-AB12C');
    expect(shareMessage('en', url)).toBe(EN + url);
    expect(shareMessage('es', url)).toBe(ES + url);
  });
  it('builds one-tap text and WhatsApp links that carry the whole message', () => {
    const text = shareMessage('en', referralUrl('TIDY-AB12C'));
    expect(decodeURIComponent(smsShareHref(text).replace('sms:?&body=', ''))).toBe(text);
    expect(decodeURIComponent(whatsappShareHref(text).replace('https://wa.me/?text=', ''))).toBe(text);
  });
  it('puts the share link in the first lines of the confirmation text', () => {
    const en = reservationConfirmSms('Maria', cfg, ['lawn'], 'en', null, 'TIDY-AB12C');
    expect(en.startsWith(`Tidy: Maria, you're reserved. Give $50. Get $50, plus $10 every month they stay. Send this to a neighbor: ${EN}jointidy.co/refer?ref=TIDY-AB12C\n\n`)).toBe(true);
    expect(en.indexOf('TIDY-AB12C')).toBeLessThan(en.indexOf('Nothing to pay now'));
    expect(en).toContain('Questions: (786) 829-1141');
    expect(isGsm(en)).toBe(true);
    const es = reservationConfirmSms('Maria', cfg, ['lawn'], 'es', null, 'TIDY-AB12C');
    expect(es.startsWith(`Tidy: Maria, tu lugar está reservado. Regala $50. Recibe $50, más $10 cada mes que se queden. Envía esto a un vecino: ${ES}jointidy.co/refer?ref=TIDY-AB12C\n\n`)).toBe(true);
    expect(reservationConfirmSms('Maria', cfg, ['lawn'], 'en', null, null)).not.toContain('$50');
  });
  it('puts the share link first in the confirmation email', () => {
    for (const lang of ['en', 'es'] as const) {
      const { html } = foundingConfirmEmail({ ...row, lang }, cfg, [], null, 'TIDY-AB12C');
      const share = html.indexOf('https://jointidy.co/refer?ref=TIDY-AB12C');
      expect(share).toBeGreaterThan(-1);
      // First paragraph under the approved heading and pill, ahead of the payment paragraph.
      expect(share).toBeLessThan(html.lastIndexOf(lang === 'es' ? 'Sin cargo hoy.' : 'No charge today.'));
      expect(html).toContain((lang === 'es' ? ES : EN).replace(/\+/g, '+').trim().slice(0, 40));
    }
  });
  it('follows up on day 3 and day 10 only', () => {
    const now = new Date('2026-12-20T15:00:00Z');
    const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
    expect(nudgeKind(ago(2.9), now)).toBeNull();
    expect(nudgeKind(ago(3), now)).toBe('d3');
    expect(nudgeKind(ago(9.9), now)).toBe('d3');
    expect(nudgeKind(ago(10), now)).toBe('d10');
    expect(nudgeKind('not a date', now)).toBeNull();
  });
  it('words the follow-up as approved, with the personal link', () => {
    expect(NUDGE_LINE.en).toBe("Know a neighbor who'd want this? Share your link, you each get $50.");
    const sms = nudgeSms('en', 'TIDY-AB12C');
    expect(sms).toBe("Tidy: Know a neighbor who'd want this? Share your link, you each get $50. jointidy.co/refer?ref=TIDY-AB12C Reply STOP to opt out.");
    expect(isGsm(sms)).toBe(true);
    expect(nudgeSms('es', 'TIDY-AB12C')).toContain('Responde STOP para cancelar.');
    const mail = referralNudgeEmail('en', 'Maria', 'TIDY-AB12C');
    expect(mail.subject).toBe("Know a neighbor who'd want this?");
    expect(mail.html).toContain('https://jointidy.co/refer?ref=TIDY-AB12C');
    expect(referralNudgeEmail('es', 'Maria', 'TIDY-AB12C').subject).toBe('¿Conoces a un vecino que quiera esto?');
  });
  it('keeps the price-step line and never says usted', () => {
    expect(PRICE_STEP_LINE.en).toBe('Reserving with a neighbor? You each get $50.');
    expect(`${PRICE_STEP_LINE.es} ${NUDGE_LINE.es} ${ES}`).not.toMatch(/\busted\b/i);
  });
  it('sends follow-ups only inside the texting window and only once per reservation', () => {
    const src = readFileSync('supabase/functions/_shared/referral-nudge.ts', 'utf8');
    expect(src).toContain('if (!isWindowOpen(now)) return');
    expect(src.indexOf("from('referral_nudge_sends').insert")).toBeLessThan(src.indexOf('sendBrevoEmail({'));
  });
});
