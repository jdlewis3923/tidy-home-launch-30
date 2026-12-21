// Every customer text is signed "Tidy Home Concierge Customer Service" (owner rule, Dec 21 2026).
// Applied once, at send time, so queued and code-built texts are covered alike. Pro, candidate and
// owner texts are never signed here. Pure: no database, no sending.
import { looksSpanish } from './gsm.ts';

export const TEXT_SIGN = { en: 'Tidy Home Concierge Customer Service', es: 'Servicio al Cliente de Tidy Home Concierge' } as const;

/** Producers (sms `triggered_by`) whose texts go to customers. */
const CUSTOMER_PRODUCERS = new Set([
  'reservation-submit', 'reservation-admin', 'referral-nudge', 'founding_recovery', 'founding_text_my_price',
  'twilio-inbound-sms', 'twilio-voice', 'growth-asks', 'member-followups', 'submit-visit-rating', 'pro-visit-action',
  'price-text-send', 'request-addon', 'admin-quote', 'size-confirm', 'assisted-reservation', 'lifecycle-tick',
  'map-intake', 'send-zapier-event',
]);
/** Templates from those producers that go to a Pro, or are carrier keyword replies. */
const NOT_CUSTOMER = /^(pro_praise|consent-)/;

export function isCustomerText(triggeredBy: string | null | undefined, templateName: string | null | undefined): boolean {
  if (!triggeredBy || !CUSTOMER_PRODUCERS.has(triggeredBy)) return false;
  if (triggeredBy === 'pro-visit-action') return templateName === 'pro_on_my_way';
  return !NOT_CUSTOMER.test(templateName ?? '');
}

/** Adds the signature once: before a closing STOP line, replacing a "Tidy:" opener or a "- Tidy" sign-off. */
export function signCustomerText(body: string, lang?: 'en' | 'es'): string {
  const text = body.trim();
  if (!text || text.includes(TEXT_SIGN.en) || text.includes(TEXT_SIGN.es)) return body;
  const sign = TEXT_SIGN[lang ?? (looksSpanish(text) ? 'es' : 'en')];
  const stop = text.match(/\s*((?:Reply|Responde) STOP[^.\n]*\.?)\s*$/i);
  const core = (stop ? text.slice(0, stop.index) : text)
    .replace(/^(\[TEST\] )?Tidy: /, '$1')
    .replace(/\s*[—–-]\s*(Team )?Tidy\s*$/, '')
    .trimEnd();
  return `${core} - ${sign}${stop ? `. ${stop[1]}` : ''}`;
}
