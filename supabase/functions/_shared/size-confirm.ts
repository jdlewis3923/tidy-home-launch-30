// The "We confirm your size within 24 hours" promise on /founding (owner rule, 8 Dec 2026).
// Pure rules only: who is ready, what the message says, which channel carries it.
// The sender lives in size-confirm-run.ts and runs on the hourly assisted-reservation tick.
import { totalLine } from './price-display.ts';
import { toGsm } from './gsm.ts';
import { isWindowOpen, nextOpenWindow } from './sms-window.ts';

/** Reservations made before this instant are never messaged or alerted by this flow. */
export const SIZE_CONFIRM_START = '2026-12-08T16:30:00Z';
export const SIZE_ALERT_AFTER_MS = 20 * 3600 * 1000;
export const SIZE_PROMISE_MS = 24 * 3600 * 1000;
const SITE = 'https://jointidy.co';

export type SizeRow = {
  id: string; created_at: string; status: string; first_name: string | null; lang: string | null;
  services: string[] | null; monthly_cents: number | null; sms_consent: boolean | null; phone: string | null;
  cleaning_verified_at: string | null; cleaning_verified_size: string | null; cleaning_size_confirmation: string | null; cleaning_confirm_token: string | null;
  lawn_verified_at: string | null; lawn_verified_size: string | null; lawn_size_confirmation: string | null; lawn_confirm_token: string | null;
};
export type SizeState = 'none' | 'waiting' | 'confirmed' | 'approve' | 'quote';

/**
 * none: nothing to measure (Car Care only) or the customer already answered.
 * waiting: a selected service is still unverified. confirmed: sizes verified, price stands.
 * approve: the measured size costs more and the customer must approve. quote: priced by hand.
 */
export function sizeState(r: SizeRow): SizeState {
  const clean = (r.services ?? []).includes('cleaning'); const lawn = (r.services ?? []).includes('lawn');
  if (!clean && !lawn) return 'none';
  if ((clean && !r.cleaning_verified_at) || (lawn && !r.lawn_verified_at)) return 'waiting';
  if ((clean && r.cleaning_verified_size === 'custom') || (lawn && r.lawn_verified_size === 'custom')) return 'quote';
  const states = [clean ? r.cleaning_size_confirmation : null, lawn ? r.lawn_size_confirmation : null].filter(Boolean);
  if (states.includes('declined')) return 'none';
  if (states.includes('pending')) return 'approve';
  return 'confirmed';
}

export function approveLink(r: SizeRow): string | null {
  if (r.cleaning_size_confirmation === 'pending' && r.cleaning_confirm_token) return `${SITE}/cleaning-size/${r.cleaning_confirm_token}`;
  if (r.lawn_size_confirmation === 'pending' && r.lawn_confirm_token) return `${SITE}/lawn-size/${r.lawn_confirm_token}`;
  return null;
}

const noun = (r: SizeRow, es: boolean) => {
  const clean = (r.services ?? []).includes('cleaning'); const lawn = (r.services ?? []).includes('lawn');
  if (clean && lawn) return es ? 'tu hogar y tu grama' : 'your home and lawn';
  if (lawn) return es ? 'tu grama' : 'your lawn';
  return es ? 'tu hogar' : 'your home';
};

export type SizeMessage = { kind: 'confirmed' | 'approve' | 'quote'; sms: string; subject: string; text: string; cta?: string; ctaLabel?: string };
/** Spanish is always "tú". An "approve" message with no working link is not sendable (null). */
export function sizeMessage(r: SizeRow): SizeMessage | null {
  const state = sizeState(r); if (state === 'none' || state === 'waiting') return null;
  const es = r.lang === 'es'; const lang = es ? 'es' : 'en'; const first = (r.first_name ?? '').trim().split(/\s+/)[0] || (es ? 'Hola' : 'Hi');
  const what = noun(r, es); const stop = es ? 'Responde STOP para cancelar.' : 'Reply STOP to opt out.';
  if (state === 'confirmed') {
    const price = totalLine((r.monthly_cents ?? 0) / 100, es);
    const text = es
      ? `Confirmamos el tamaño de ${what}. Tu precio es ${price}. No se cobra nada hasta que confirmes tu plan.`
      : `We confirmed the size of ${what}. Your price is ${price}. Nothing is charged until you confirm your plan.`;
    return { kind: 'confirmed', sms: toGsm(`Tidy: ${first}, ${text.charAt(0).toLowerCase()}${text.slice(1)} ${stop}`, lang), subject: es ? 'Tu tamaño está confirmado' : 'Your size is confirmed', text };
  }
  if (state === 'approve') {
    const url = approveLink(r); if (!url) return null;
    const text = es
      ? `Medimos ${what} y el tamaño cambia tu precio. Revisa y aprueba tu precio final. No se cobra nada hasta que lo apruebes.`
      : `We measured ${what} and the size changes your price. Please review and approve your final price. Nothing is charged until you approve.`;
    return { kind: 'approve', sms: toGsm(es ? `Tidy: ${first}, medimos ${what}. Revisa y aprueba tu precio final: ${url} ${stop}` : `Tidy: ${first}, we measured ${what}. Review and approve your final price: ${url} ${stop}`, lang), subject: es ? 'Confirma el tamaño y tu precio' : 'Please review your size and price', text, cta: url, ctaLabel: es ? 'Revisar y aprobar' : 'Review and approve' };
  }
  const text = es
    ? `Revisamos ${what} y necesita una cotización personalizada. Te la enviaremos antes de cualquier cobro.`
    : `We reviewed ${what} and it needs a custom quote. We will send it to you before anything is charged.`;
  return { kind: 'quote', sms: toGsm(`Tidy: ${first}, ${text.charAt(0).toLowerCase()}${text.slice(1)} ${stop}`, lang), subject: es ? 'Tu cotización personalizada de Tidy' : 'Your Tidy custom quote', text };
}

/**
 * Text needs consent and a phone. Texts only leave Mon-Sat 8 AM-6 PM ET, so when the next
 * open window falls after the 24-hour mark the email goes too. No consent: email only.
 */
export function sizeChannel(r: SizeRow, phoneOk: boolean, now: Date): { channel: 'sms' | 'email' | 'sms_and_email'; releaseAt: Date | null } {
  if (!r.sms_consent || !phoneOk) return { channel: 'email', releaseAt: null };
  const releaseAt = isWindowOpen(now) ? now : nextOpenWindow(now);
  const late = releaseAt.getTime() > new Date(r.created_at).getTime() + SIZE_PROMISE_MS;
  return { channel: late ? 'sms_and_email' : 'sms', releaseAt };
}

/** Owner alert: still unverified 20 hours after reserving (only reservations made after the start). */
export const sizeAlertDue = (r: SizeRow, now: Date) =>
  r.status === 'reserved' && r.created_at >= SIZE_CONFIRM_START && sizeState(r) === 'waiting' && now.getTime() - new Date(r.created_at).getTime() >= SIZE_ALERT_AFTER_MS;
