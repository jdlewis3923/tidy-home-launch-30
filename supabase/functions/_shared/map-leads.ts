// MAP phone-lead texts and the decisions around them. Pure: no database, no sending.
// Every text is signed "Tidy Customer Care", names no person, and carries only (786) 829-1141.
import { toGsm } from './gsm.ts';
import { BILLED_MONTHLY, CLEANING_MONTHLY, SHINE_MONTHLY, cleaningSizeFromRange, type CanonCadence } from './pricing-canon.ts';
import { CADENCE_WORDS, totalLine } from './price-display.ts';
import { MAP_AREA_ZIPS, buildMapPlan, mapCleaningRange, type MapParsed, type MapPlanLine } from './map-policy.ts';

export const MAP_PHONE = '(786) 829-1141';
export const MAP_LEAD_KINDS = ['followup', 'reserve', 'plan_link', 'waitlist', 'yes_ack'] as const;
export type MapLeadKind = typeof MAP_LEAD_KINDS[number];
export const isMapLeadKind = (kind: string): kind is MapLeadKind => (MAP_LEAD_KINDS as readonly string[]).includes(kind);

const SERVICE: Record<'cleaning' | 'lawn', [string, string]> = { cleaning: ['House Cleaning', 'Limpieza del hogar'], lawn: ['Lawn Care', 'Cuidado de la grama'] };
const SIGN: [string, string] = ['Tidy Customer Care', 'Tidy Customer Care'];
const STOP: [string, string] = ['Reply STOP to opt out.', 'Responde STOP para cancelar.'];
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const firstName = (p: MapParsed) => p.caller.trim().split(/\s+/)[0] ?? '';

/**
 * The price range for the services the caller asked about. Always one "from" price per service, never a range: a known
 * home or lawn size gives that size's once-a-month price, an unknown size gives the entry price.
 */
export function mapPriceRange(p: MapParsed, es: boolean): string {
  const i = es ? 1 : 0, mo = es ? '/mes' : '/mo';
  const asked = (p.services ?? []).filter((s): s is 'cleaning' | 'lawn' => s === 'cleaning' || s === 'lawn');
  const services = asked.length ? asked : (['cleaning', 'lawn'] as const);
  const range = mapCleaningRange(p.plan ?? {});
  const home = range && range !== 'quote' ? (p.plan?.bathrooms != null ? cleaningSizeFromRange(range, p.plan.bathrooms) : range) : null;
  const size = (svc: 'cleaning' | 'lawn') => svc === 'lawn' ? p.plan?.lawn_size : typeof home === 'number' ? home : undefined;
  const parts = services.map(svc => {
    const s = size(svc);
    const table = svc === 'cleaning' ? CLEANING_MONTHLY : BILLED_MONTHLY.lawn;
    const row = s ? (table as Record<number, Record<CanonCadence, number>>)[s] : null;
    const from = (row ?? (table as Record<number, Record<CanonCadence, number>>)[1]).monthly;
    return `${SERVICE[svc][i]}: ${es ? 'desde' : 'from'} ${money(from)}${mo}`;
  });
  const car = (p.services ?? []).includes('detailing') ? (es ? ` Cuidado del carro: desde $${SHINE_MONTHLY[1]}/mes.` : ` Car care: from $${SHINE_MONTHLY[1]}/mo.`) : '';
  return `${parts.join('. ')}.${car}`;
}

const planLines = (lines: MapPlanLine[], es: boolean) => lines.map(l => `${SERVICE[l.service][es ? 1 : 0]}, ${CADENCE_WORDS[l.cadence][es ? 1 : 0].toLowerCase()}: ${totalLine(l.monthly, es)}`).join('. ');

/** Only the details MAP did not already collect, joined naturally. */
export function missingList(p: Pick<MapParsed, 'caller' | 'address' | 'email' | 'zip'>, es: boolean): string {
  const full = (p.caller ?? '').trim().split(/\s+/).filter(Boolean).length >= 2;
  const items = [
    !full && (es ? 'tu nombre completo' : 'your full name'),
    !(p.address ?? '').trim() && (es ? 'la dirección del servicio' : 'your service address'),
    !/@/.test(p.email ?? '') && (es ? 'tu correo' : 'your email'),
  ].filter(Boolean) as string[];
  if (!items.length) return es ? 'confirmar que todo está correcto' : 'a quick confirmation that everything is correct';
  if (items.length === 1) return items[0];
  return items.slice(0, -1).join(', ') + (es ? ' y ' : ' and ') + items[items.length - 1];
}

/** One customer text per kind. `url` is the caller's private link ('' for kinds that carry none). */
export function mapLeadText(kind: MapLeadKind, p: MapParsed, url: string, lines: MapPlanLine[] = []): string {
  const es = p.language === 'es', first = firstName(p), total = lines.reduce((n, l) => n + l.monthly, 0);
  // Every caller text opens the same way: greeting, then the signature, then a comma.
  const open = es ? `¡Hola${first ? ` ${first}` : ''}! ${SIGN[1]},` : `Hi${first ? ` ${first}` : ''}! ${SIGN[0]},`;
  const when = p.plan?.day ? (es ? ` Anotamos tu preferencia de día y la confirmaremos.` : ` We noted your preferred day and will confirm it.`) : '';
  const text = {
    followup: es
      ? `${open} dando seguimiento a tu llamada. ${mapPriceRange(p, true)} Tu plan: ${url} Responde aquí y te ayudamos a dejar tu plan listo, o llama al ${MAP_PHONE}. $0 hoy, sin tarjeta; no se cobra nada hasta después de tu primera visita. ${STOP[1]}`
      : `${open} following up on your call. ${mapPriceRange(p, false)} Your plan: ${url} Reply here and we'll help you set up your plan, or call ${MAP_PHONE}. $0 today, no card; nothing is charged until after your first visit. ${STOP[0]}`,
    reserve: es
      ? `${open} tu plan de Tidy está guardado a tu nombre. $0 hoy, sin tarjeta; no se cobra nada hasta después de tu primera visita. ${planLines(lines, true)}. Total ${totalLine(total, true)}.${when} Revisa y confirma con un toque: ${url} ¿Algo que cambiar? Llama al ${MAP_PHONE}. ${STOP[1]}`
      : `${open} your Tidy booking is saved under your name. $0 today, no card; nothing is charged until after your first visit. ${planLines(lines, false)}. Total ${totalLine(total)}.${when} Review and confirm in one tap: ${url} Anything to change? Call ${MAP_PHONE}. ${STOP[0]}`,
    plan_link: es
      ? `${open} gracias por tu llamada. Tu plan está listo para revisar: ${url} Elige tus opciones y contrata tu Tidy: $0 hoy, sin tarjeta. ¿Preguntas? Responde aquí o llama al ${MAP_PHONE}. ${STOP[1]}`
      : `${open} thank you for your call. Your plan is ready to review: ${url} Choose your options and book: $0 today, no card. Questions? Reply here or call ${MAP_PHONE}. ${STOP[0]}`,
    waitlist: es
      ? `${open} gracias por tu llamada. Todavía no atendemos el código postal ${p.zip}. ¿Quieres que te agreguemos a nuestra lista de interés para esa zona? Responde aquí con tu correo y te avisaremos cuando Tidy esté disponible allí. ${STOP[1]}`
      : `${open} thank you for your call. We do not serve ZIP ${p.zip} yet. Would you like us to add you to our interest list for it? Reply here with your email and we'll let you know when Tidy is available there. ${STOP[0]}`,
    yes_ack: es
      ? `${open} gracias. Para dejar tu plan listo solo nos falta ${missingList(p, true)}: respóndenos aquí o llama al ${MAP_PHONE}. No necesitas tarjeta. ${STOP[1]}`
      : `${open} thank you. To finish your booking we only need ${missingList(p, false)}: reply here or call ${MAP_PHONE}. No card needed. ${STOP[0]}`,
  }[kind];
  return toGsm(text, es ? 'es' : 'en');
}

/** YES / SI / SÍ, with or without punctuation. Anything longer is a normal reply for the team. */
export const isYesReply = (body: string) => /^(yes|si)$/.test(body.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, ''));

/** A YES counts only after a follow-up or plan-link text went out for that call, and only once. */
export function yesEligible(actions: { channel: string; kind: string; state: string }[]): boolean {
  const sms = actions.filter(a => a.channel === 'sms');
  return sms.some(a => ['followup', 'plan_link', 'signup', 'reminder'].includes(a.kind) && ['accepted', 'queued'].includes(a.state))
    && !sms.some(a => ['reserve', 'reserve_yes'].includes(a.kind));
}

export type MapSmsGate = 'simulate' | 'off' | 'skip_stop' | 'skip_candidate' | 'skip_no_consent' | 'queue' | 'send';
/**
 * Whether one MAP text may go out. Test rows never send, nothing sends while replies are off, STOP and
 * candidates are never texted, and a closed texting window parks the message instead of sending it.
 */
export function mapSmsGate(a: { isTest: boolean; enabled: boolean; stopped: boolean; candidate: boolean; category: string; marketing: boolean; marketingAllowed: boolean; windowOpen: boolean }): MapSmsGate {
  if (a.isTest) return 'simulate';
  if (!a.enabled) return 'off';
  if (a.stopped) return 'skip_stop';
  if (a.candidate || a.category === 'PRO') return 'skip_candidate';
  if (a.marketing && !a.marketingAllowed) return 'skip_no_consent';
  return a.windowOpen ? 'send' : 'queue';
}

/** Out-of-area caller worth saving to the waitlist: a real ZIP outside the three, asking about service. */
export const isOutOfArea = (p: MapParsed) => /^\d{5}$/.test(p.zip) && !MAP_AREA_ZIPS.includes(p.zip) && (p.category === 'SIGNUP' || p.category === 'RESERVE');

const sample = (lang: 'en' | 'es', extra: Partial<MapParsed>): MapParsed => ({ caller: 'Maria Lopez', phone: '+13055550100', email: '', address: '7400 SW 120 St', zip: '33156', reason: '', message: '', category: 'SIGNUP', service: 'cleaning', services: ['cleaning', 'lawn'], language: lang, confidence: .95, plan: {}, ...extra });
/** Every new customer text with sample data, exactly as the worker renders it. For the admin preview page. */
export function mapLeadPreviews() {
  const full = { sqft: 1800, bathrooms: 2, lawn_size: 2 as const, cadence: 'biweekly' as const, day: 'Tuesday', time: 'morning' as const, reserve_yes: true };
  const rows: { key: string; title: string; when: string; kind: MapLeadKind; extra: Partial<MapParsed>; url: string }[] = [
    { key: 'followup_unknown', title: 'Follow-up after a call (size not given)', when: 'In-area SIGNUP, FAQ not answered or "wants the link". One text per call, within 5 minutes during texting hours.', kind: 'followup', extra: {}, url: 'https://jointidy.co/founding?src=map&zip=33156&lead=sample' },
    { key: 'followup_sized', title: 'Follow-up after a call (size given)', when: 'Same text when the operator noted the home and lawn size.', kind: 'followup', extra: { plan: { sqft: 1800, bathrooms: 2, lawn_size: 2 } }, url: 'https://jointidy.co/founding?src=map&zip=33156&lead=sample' },
    { key: 'reserve', title: 'Founding spot saved on the call', when: 'RESERVE with everything collected, or a YES reply when we have everything.', kind: 'reserve', extra: { category: 'RESERVE', plan: full }, url: 'https://jointidy.co/reserve/confirm/phone/sample' },
    { key: 'plan_link', title: 'Plan link (information missing)', when: 'RESERVE with something missing. The call is flagged in the MAP inbox.', kind: 'plan_link', extra: { category: 'RESERVE' }, url: 'https://jointidy.co/founding?src=map&zip=33156&lead=sample' },
    { key: 'yes_ack', title: 'Reply to YES (information missing)', when: 'The caller replied YES but we cannot save the spot yet. The owner is alerted.', kind: 'yes_ack', extra: {}, url: '' },
    { key: 'waitlist', title: 'Out-of-area caller', when: 'Any SIGNUP or RESERVE caller outside 33156, 33183 and 33186. Saved to the waitlist.', kind: 'waitlist', extra: { zip: '33143' }, url: '' },
  ];
  return rows.map(r => {
    const one = (lang: 'en' | 'es') => { const p = sample(lang, r.extra), built = buildMapPlan(p, false); return mapLeadText(r.kind, p, r.url && lang === 'es' && r.kind === 'reserve' ? `${r.url}?lang=es` : r.url, built.ok ? built.lines : []); };
    return { key: r.key, title: r.title, when: r.when, en: one('en'), es: one('es') };
  });
}
