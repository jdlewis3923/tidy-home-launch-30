// When the owner must call a Spanish-speaking lead, and what the alert says (owner, Dec 30 2026). Pure; tested in src/test/callback-rules.test.ts.
import { BILLED_MONTHLY, CLEANING_MONTHLY, SHINE_MONTHLY, type CanonCadence, type CanonSize, type CleaningSize } from './pricing-canon.ts';
import { quote, type Quote, type QuoteFacts } from './quote-engine.ts';
import { easternHour } from './sms-window.ts';

export type CallbackReason = 'phone_only' | 'asked_for_call' | 'text_undeliverable' | 'assisted_enrollment';
export const REASON_LINE: Record<CallbackReason, string> = {
  phone_only: 'Phone only: no permission to text',
  asked_for_call: 'Asked for a call',
  text_undeliverable: 'Our text could not be delivered',
  assisted_enrollment: 'Asked for help enrolling',
};

/** Urgent (texted right away) 9 AM-8 PM ET; outside that it goes to the next digest. */
export const callbackTier = (now = new Date()): 'urgent' | 'digest' => { const h = easternHour(now); return h >= 9 && h < 20 ? 'urgent' : 'digest'; };

/** A Meta form lead the owner must phone. People who chose to see the price online asked for neither a call nor a text. */
export function metaCallback(l: { lang: string | null; sms_consent?: boolean; details: Record<string, unknown> | null }): CallbackReason | null {
  const d = l.details ?? {};
  if (l.lang !== 'es') return null;
  if (d.contact_choice === 'call') return 'asked_for_call';
  if (d.contact_choice === 'online' || d.contact_choice === 'none') return null;
  return d.contact_choice === 'text' || d.text_consent === true || l.sms_consent === true ? null : 'phone_only';
}

const usd = (n: number) => `$${n.toLocaleString('en-US')}`;
const trio = (m: Record<CanonCadence, number>) => `${usd(m.monthly)} once a month, ${usd(m.biweekly)} every 2 weeks, ${usd(m.weekly)} weekly (all per month)`;
/** Every frequency for their size from the engine; with no confirmed size, the starting price and what to ask. */
export function verifiedPrices(f: QuoteFacts | null): string[] {
  if (!f?.services?.length) return ['Service not known yet: ask which service, then the size.'];
  const q: Quote = quote({ ...f, cleaning_cadence: null, lawn_cadence: null });
  if (q.in_area === false) return [`ZIP ${f.zip} is outside our area: offer the interest list, no price.`];
  const out = q.lines.map((l) => {
    const opts = (o: { cadence: CanonCadence; monthly: number }[]) => (l.service === 'car' ? `${usd(o[0].monthly)} a month, 2 washes` : trio(Object.fromEntries(o.map((x) => [x.cadence, x.monthly])) as Record<CanonCadence, number>));
    return `${l.service}, ${l.size_name}: ${opts(l.options)}${l.range_high ? `; or ${l.range_high.size_name}: ${opts(l.range_high.options)}` : ''}`;
  });
  for (const s of f.services) if (!q.lines.some((l) => l.service === s)) {
    out.push(s === 'cleaning' ? `cleaning, size not confirmed: Size 1 is ${trio(CLEANING_MONTHLY[1])}` : s === 'lawn' ? `lawn, size not confirmed: Small is ${trio(BILLED_MONTHLY.lawn[1])}` : `car, vehicle not known: from ${usd(SHINE_MONTHLY[1])} a month`);
  }
  if (q.needs.length) out.push(`Ask: ${q.needs.map((n) => n.replace(/ \(a home with[^)]*\)/, '')).join('; ')}`);
  for (const e of q.escalate) out.push(`Do not price: ${e}`);
  return out;
}
/** All sizes, for the full alert body when the size is not known. */
export const cleaningMenu = () => ([1, 2, 3, 4, 5] as CleaningSize[]).map((s) => `${['Up to 1,400 sq ft (up to 2 baths)', '1,400-2,200 (2.5)', '2,200-3,200 (3.5)', 'Estate 3,200-4,800 (5)', 'Estate Plus 4,800-7,000 (6.5)'][s - 1]}: ${trio(CLEANING_MONTHLY[s])}`).join('\n');
export const lawnMenu = () => ([1, 2, 3] as CanonSize[]).map((s) => `${['Small', 'Standard', 'Large'][s - 1]}: ${trio(BILLED_MONTHLY.lawn[s])}`).join('\n');
export function sizeKnown(f: QuoteFacts | null, saved?: string | null): string {
  const bits = [f?.home_sqft && `${f.home_sqft.toLocaleString('en-US')} sq ft`, f?.bedrooms && `${f.bedrooms} bedrooms`, f?.bathrooms && `${f.bathrooms} bathrooms`,
    f?.lawn_sqft && `${f.lawn_sqft.toLocaleString('en-US')} sq ft of grass`, f?.lawn_size && `${['small', 'standard', 'large'][f.lawn_size - 1]} lawn`, f?.vehicle].filter(Boolean).join(', ');
  return bits || saved || 'not known';
}
