// Member expansion rules (owner brief, Dec 30 2026, phase 1). Pure: no database, no sending, no clock of its own.
// Every switch lives in app_settings.member_expansion and defaults to off.
import {
  type CanonCadence, type CanonService, type CleaningSize, type VehicleClass,
  VEHICLE_CLASS_SIZE, cadenceFor, monthlyPrice, sizeFromTurfSqFt,
} from './pricing-canon.ts';

export const EXPANSION_KEY = 'member_expansion';
export type ExpansionFlags = { promo_enabled: boolean; first_visit_v2_enabled: boolean; monthly_gift_enabled: boolean };
/** Only a literal true turns a part on; a missing or broken setting means off. */
export function expansionFlags(v: unknown): ExpansionFlags {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return { promo_enabled: o.promo_enabled === true, first_visit_v2_enabled: o.first_visit_v2_enabled === true, monthly_gift_enabled: o.monthly_gift_enabled === true };
}

export type Lang = 'en' | 'es';
export type Step = 'day5' | 'day16' | 'day30';
/** Days after the first completed visit: [from, before). A step missed in its window is passed over, never stacked. */
export const STEP_WINDOWS: { step: Step; from: number; before: number }[] = [
  { step: 'day5', from: 5, before: 16 }, { step: 'day16', from: 16, before: 30 }, { step: 'day30', from: 30, before: 46 },
];
export const JOURNEY_LAST_DAY = 45;
export const MAX_PROMOS = 3;
export const MARKETING_GAP_DAYS = 7;
const DAY = 86_400_000;

/** The one spacing rule: 7 days between any two marketing sends to a member, looking back and ahead. */
export function marketingGap(at: Date, sent: (string | null | undefined)[]): { ok: true } | { ok: false; until: Date } {
  const near = sent.map((s) => Date.parse(s ?? '')).filter((t) => Number.isFinite(t) && Math.abs(t - at.getTime()) < MARKETING_GAP_DAYS * DAY);
  return near.length ? { ok: false, until: new Date(Math.max(...near) + MARKETING_GAP_DAYS * DAY) } : { ok: true };
}

export interface MemberFacts {
  isTest: boolean;
  active: boolean; paused: boolean; canceling: boolean; paid: boolean; yearly: boolean;
  services: CanonService[];
  /** Services held when the first journey message went out; null before that. */
  servicesAtStart: CanonService[] | null;
  /** A plan line was added after the first completed visit. */
  addedSinceFirstVisit: boolean;
  completedVisits: string[];
  lowRating: boolean; openFollowup: boolean; openIssue: boolean;
  unsubscribed: boolean; smsStopped: boolean;
  email: string | null; phone: string | null;
  /** user_consents kind 'sms_marketing', latest row granted. The service-text consent ('sms') never counts. */
  smsMarketingConsent: boolean;
  marketingSentAt: string[];
  stepsSent: Step[];
  interest: CanonService[];
  /** Services with at least one cleared Pro covering this member's ZIP. */
  readyServices: CanonService[];
}

/** Why this member must not get any promotion right now; null when they may. */
export function stopReason(f: MemberFacts, allowTest = false): string | null {
  if (f.isTest && !allowTest) return 'test_record';
  if (f.canceling) return 'canceled';
  if (f.paused) return 'paused';
  if (!f.active) return 'not_active';
  if (!f.paid) return 'not_paid';
  if (f.unsubscribed) return 'unsubscribed';
  if (f.smsStopped) return 'stop';
  if (f.lowRating) return 'low_rating';
  if (f.openFollowup) return 'rating_followup_open';
  if (f.openIssue) return 'open_issue';
  return null;
}

export function converted(f: MemberFacts): boolean {
  return f.addedSinceFirstVisit || (!!f.servicesAtStart && f.services.some((s) => !f.servicesAtStart!.includes(s)));
}

/** One service only. Recorded interest wins; otherwise cleaning → lawn, lawn or car → cleaning. */
export function recommend(services: CanonService[], interest: CanonService[]): CanonService | null {
  const all: CanonService[] = ['cleaning', 'lawn', 'detailing'];
  const missing = all.filter((s) => !services.includes(s));
  if (!services.length || !missing.length) return null;
  return interest.find((s) => missing.includes(s)) ?? (services.length === 1 && services[0] === 'cleaning' ? 'lawn' : missing[0]);
}

/** Email always. A text only for a member with no email AND the separate promotional-text consent. Never both. */
export function pickChannel(f: Pick<MemberFacts, 'email' | 'phone' | 'smsStopped' | 'smsMarketingConsent'>): 'email' | 'sms' | null {
  if (f.email) return 'email';
  return f.phone && !f.smsStopped && f.smsMarketingConsent ? 'sms' : null;
}

export type Decision =
  | { action: 'send'; step: Step; channel: 'email' | 'sms'; service: CanonService }
  | { action: 'wait' | 'skip' | 'ended'; reason: string; step?: Step; until?: string };

export function decideStep(f: MemberFacts, now: Date, allowTest = false): Decision {
  const stop = stopReason(f, allowTest);
  if (stop) return { action: 'ended', reason: stop };
  if (f.yearly) return { action: 'ended', reason: 'yearly_plan' }; // a service cannot join a prepaid-year plan
  const first = f.completedVisits.map((v) => Date.parse(v)).filter(Number.isFinite).sort((a, b) => a - b)[0];
  if (first === undefined) return { action: 'wait', reason: 'no_completed_visit' };
  if (converted(f)) return { action: 'ended', reason: 'service_added' };
  if (f.services.length >= 3) return { action: 'ended', reason: 'has_all_services' };
  const day = Math.floor((now.getTime() - first) / DAY);
  if (day > JOURNEY_LAST_DAY) return { action: 'ended', reason: 'past_day_45' };
  if (f.stepsSent.length >= MAX_PROMOS) return { action: 'ended', reason: 'three_sent' };
  const step = STEP_WINDOWS.find((w) => day >= w.from && day < w.before)?.step;
  if (!step) return { action: 'wait', reason: 'before_day_5' };
  if (f.stepsSent.includes(step)) return { action: 'wait', reason: 'already_sent', step };
  if (step === 'day30' && f.completedVisits.length < 2) return { action: 'wait', reason: 'needs_second_visit', step };
  const service = recommend(f.services, f.interest);
  if (!service) return { action: 'ended', reason: 'nothing_to_recommend' };
  if (!f.readyServices.includes(service)) return { action: 'skip', reason: `no_cleared_pro:${service}`, step };
  const channel = pickChannel(f);
  if (!channel) return { action: 'skip', reason: 'no_allowed_channel', step };
  const gap = marketingGap(now, f.marketingSentAt);
  if (gap.ok === false) {
    if ((gap.until.getTime() - first) / DAY > JOURNEY_LAST_DAY) return { action: 'ended', reason: 'pushed_past_day_45', step };
    return { action: 'wait', reason: 'marketing_spacing', step, until: gap.until.toISOString() };
  }
  return { action: 'send', step, channel, service };
}

/** Which email follows a completed visit. The new one replaces the rating email (#42) on the first visit only. */
export function visitEmailChoice(a: { enabled: boolean; templateReady: boolean; isTest: boolean; firstCompleted: boolean; ratingToken: string | null | undefined }): 'first_visit' | 'rating' {
  return a.enabled && a.templateReady && !a.isTest && a.firstCompleted && !!a.ratingToken ? 'first_visit' : 'rating';
}

export type Gift = { slot: number; status: string };
/** Once per cycle, for 2+ services, counting only gifts nobody picked yet. */
export function decideGift(f: MemberFacts, gifts: Gift[], sentThisCycle: boolean, now: Date, allowTest = false): { action: 'send'; count: 1 | 2 } | { action: 'skip'; reason: string } {
  const stop = stopReason(f, allowTest);
  if (stop) return { action: 'skip', reason: stop };
  if (f.services.length < 2) return { action: 'skip', reason: 'needs_two_services' };
  if (sentThisCycle) return { action: 'skip', reason: 'already_sent_this_cycle' };
  const open = gifts.filter((g) => g.status === 'available').length;
  if (!open) return { action: 'skip', reason: gifts.length ? 'gift_already_used' : 'no_gift_this_cycle' };
  if (!f.email) return { action: 'skip', reason: 'no_email' };
  if (!marketingGap(now, f.marketingSentAt).ok) return { action: 'skip', reason: 'marketing_spacing' };
  return { action: 'send', count: open >= 2 ? 2 : 1 };
}

// ---------- price ----------
export interface SizeFacts { cleaningVerifiedSize?: number | null; lawnSqft?: number | null; vehicleClass?: string | null }
export function knownSize(service: CanonService, s: SizeFacts): CleaningSize | null {
  if (service === 'cleaning') return [1, 2, 3, 4, 5].includes(Number(s.cleaningVerifiedSize)) ? Number(s.cleaningVerifiedSize) as CleaningSize : null;
  if (service === 'lawn') { const z = Number(s.lawnSqft) > 0 ? sizeFromTurfSqFt(Number(s.lawnSqft)) : 'quote'; return z === 'quote' ? null : z; }
  return VEHICLE_CLASS_SIZE[String(s.vehicleClass ?? '') as VehicleClass] ?? null;
}
export type Offer = { service: CanonService; cadence: CanonCadence; size: CleaningSize | null; monthly: number | null };
/** Price only from the rate card and only for a known size. The rhythm is theirs: what they asked for, else what they already have. */
export function offerFor(service: CanonService, sizes: SizeFacts, asked: string | null | undefined, current: string | null | undefined): Offer {
  const ok = (v: unknown): v is CanonCadence => v === 'monthly' || v === 'biweekly' || v === 'weekly';
  const cadence = cadenceFor(service, ok(asked) ? asked : ok(current) ? current : 'monthly');
  const size = knownSize(service, sizes);
  return { service, cadence, size, monthly: size ? monthlyPrice(service, size, cadence) : null };
}

// ---------- words ----------
const W: Record<CanonService, Record<'name' | 'activity' | 'area' | 'switch' | 'provider' | 'gift', Record<Lang, string>>> = {
  cleaning: {
    name: { en: 'home cleaning', es: 'la limpieza de tu casa' }, activity: { en: 'home cleaning', es: 'la limpieza de tu casa' },
    area: { en: 'cleaning', es: '' }, switch: { en: '', es: 'limpiar tu casa' }, provider: { en: 'cleaning company', es: 'compañía de limpieza' },
    gift: { en: 'an inside oven clean', es: 'una limpieza del horno por dentro' },
  },
  lawn: {
    name: { en: 'lawn care', es: 'el cuidado de la grama' }, activity: { en: 'lawn care', es: 'el cuidado de la grama' },
    area: { en: 'lawn', es: '' }, switch: { en: '', es: 'cuidar tu grama' }, provider: { en: 'lawn company', es: 'compañía de grama' },
    gift: { en: 'a leaf and debris cleanup', es: 'una limpieza de hojas' },
  },
  detailing: {
    name: { en: 'car care', es: 'el cuidado del carro' }, activity: { en: 'car care', es: 'el cuidado de tu carro' },
    area: { en: 'car', es: '' }, switch: { en: '', es: 'lavar tu carro' }, provider: { en: 'car wash service', es: 'servicio de lavado de carros' },
    gift: { en: 'a pet hair removal', es: 'una remoción de pelo de mascota' },
  },
};
const CADENCE: Record<CanonCadence, Record<Lang, string>> = {
  weekly: { en: 'every week', es: 'cada semana' }, biweekly: { en: 'every 2 weeks', es: 'cada 2 semanas' }, monthly: { en: 'once a month', es: 'una vez al mes' },
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
export const joinServices = (s: CanonService[], lang: Lang, k: 'name' | 'activity' = 'name') => s.map((x) => W[x][k][lang]).join(lang === 'es' ? ' y ' : ' and ');
/** Stands in for an optional paragraph: the email renderer treats an empty value as a missing one. */
const NONE = '<!-- -->';

/** `currentMonthly` is what the member really pays now, or null when their plan lines do not add up to it. */
export function stepTokens(a: { lang: Lang; services: CanonService[]; offer: Offer; currentMonthly: number | null; link: string; step: Step }): Record<string, string> {
  const { lang, services, offer } = a, es = lang === 'es', third = services.length >= 2;
  const name = W[offer.service].name[lang];
  const total = offer.monthly !== null && a.currentMonthly !== null ? a.currentMonthly + offer.monthly : null;
  const per = es ? ' al mes' : ' a month';
  const rhythm = offer.service === 'detailing' ? (es ? '2 lavados al mes' : '2 washes a month') : CADENCE[offer.cadence][lang];
  const gift = third ? (es ? 'dos extras premium elegibles sin costo' : 'two complimentary eligible premium add-ons') : (es ? 'un extra premium elegible sin costo' : 'one complimentary eligible premium add-on');
  const lines = total === null ? [] : [
    `${cap(joinServices(services, lang))}: ${money(a.currentMonthly!)}${per}`,
    `${cap(name)}, ${rhythm}: ${money(offer.monthly!)}${per}`,
    `${es ? 'Total mensual' : 'Combined membership'}: <strong>${money(total)}${per}</strong>`,
  ];
  const own: Record<Step, [string, string]> = {
    day5: ['View my price', 'Ver mi precio'], day16: ['Explore my combined membership', 'Ver mi membresía combinada'], day30: ['Expand my home team', 'Ampliar el equipo de mi hogar'],
  };
  const cta = offer.monthly === null && a.step !== 'day16' ? ['See my exact price', 'Ver mi precio exacto'] : own[a.step];
  return {
    current: joinServices(services, lang), current_activity: joinServices(services, lang, 'activity'), recommended: name,
    area: W[offer.service].area.en, switch_activity: W[offer.service].switch.es || W[offer.service].name.es, provider: W[offer.service].provider[lang],
    gift_example: W[services.includes('cleaning') ? 'cleaning' : offer.service].gift[lang],
    third_line: third ? `<p>${es ? `Agrega ${name} y tu regalo mensual pasa a ser dos extras premium sin costo.` : `Add ${name} and your monthly gift becomes two complimentary premium add-ons.`}</p>` : NONE,
    price_block: `<p><strong>${es ? 'Tu membresía personalizada' : 'Your personalized membership'}</strong><br>${[...lines, `${es ? 'Tu regalo mensual' : 'Your monthly gift'}: ${gift}`].join('<br>')}</p>`,
    cta_label: cta[es ? 1 : 0], link: a.link, ...(total !== null ? { total: money(total) } : {}),
  };
}

export function giftTokens(count: 1 | 2, lang: Lang, link: string): Record<string, string> {
  const two = count === 2;
  return lang === 'es'
    ? { gift_phrase: two ? 'tus dos extras premium sin costo' : 'tu extra premium sin costo', link }
    : { gift_phrase: two ? 'two complimentary premium add-ons' : 'one complimentary premium add-on', is_are: two ? 'are' : 'is', link };
}

/** Where a tracked link lands. Members add a service, and see their price, on My services. */
export function landingUrl(step: string, service: string | null): string {
  const p = new URLSearchParams({ ...(service ? { add: service } : {}), utm_source: 'tidy', utm_medium: 'email', utm_campaign: EXPANSION_KEY, utm_content: step.split(':')[0]! });
  return `https://jointidy.co/dashboard/services?${p}`;
}

export const STEP_EVENT: Record<Step, string> = { day5: 'EXPANSION_DAY5', day16: 'EXPANSION_DAY16', day30: 'EXPANSION_DAY30' };
export const eventFor = (step: Step, channel: 'email' | 'sms') => STEP_EVENT[step] + (channel === 'sms' ? '_SMS' : '');
export const GIFT_EVENT = 'EXPANSION_GIFT';
export const FIRST_VISIT_TEMPLATE = 'expansion_first_visit_email';
export const isExpansionTemplate = (key: string | null | undefined) => String(key ?? '').startsWith('expansion_');
