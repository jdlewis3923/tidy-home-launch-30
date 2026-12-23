import { describe, it, expect } from 'vitest';
import { parseMapLabels, mapActionPlan, buildMapPlan, mapReply, MAP_CATEGORIES, type MapPlanResult } from '../../supabase/functions/_shared/map-policy';
import { missingList, mapLeadText, mapLeadPreviews, mapPriceRange, mapSmsGate, isYesReply, yesEligible, isOutOfArea } from '../../supabase/functions/_shared/map-leads';
import { isWindowOpen } from '../../supabase/functions/_shared/sms-window';
import { CLEANING_MONTHLY, BILLED_MONTHLY } from '../../supabase/functions/_shared/pricing-canon';

const missing = (r: MapPlanResult): string[] => 'missing' in r ? r.missing : [];
const linesOf = (r: MapPlanResult) => 'lines' in r ? r.lines : [];
const call = (lines: string[]) => parseMapLabels(lines.join('\n'));
const RESERVE = ['Caller: Maria Lopez', 'Phone: 305-555-0100', 'Address: 7400 SW 120 St', 'ZIP: 33156', 'Services: cleaning and lawn', 'Home size: 1,800 sq ft', 'Bathrooms: 2', 'Lawn size: standard', 'How often: every 2 weeks', 'Preferred day: Tuesday', 'Time of day: morning', 'Language: English', 'Reserve: YES', 'Category: RESERVE', 'Message: Wants us to save her spot'];
const without = (label: string) => RESERVE.filter(l => !l.startsWith(label));
const keys = (p: ReturnType<typeof call>, consent = false) => mapActionPlan(p, consent).map(a => a.key);
const gate = (o: Partial<Parameters<typeof mapSmsGate>[0]> = {}) => mapSmsGate({ isTest: false, enabled: true, stopped: false, candidate: false, category: 'SIGNUP', marketing: false, marketingAllowed: false, windowOpen: true, ...o });

describe('MAP RESERVE on the call', () => {
  it('reads the operator answers and builds the same plan and prices as the quote calculator', () => {
    const p = call(RESERVE);
    expect(MAP_CATEGORIES).toContain('RESERVE');
    expect(p).toMatchObject({ category: 'RESERVE', zip: '33156', services: ['cleaning', 'lawn'], language: 'en', plan: { sqft: 1800, bathrooms: 2, lawn_size: 2, cadence: 'biweekly', day: 'Tuesday', time: 'morning', reserve_yes: true } });
    const built = buildMapPlan(p);
    expect(missing(built)).toEqual([]);
    expect(linesOf(built)).toEqual([
      { service: 'cleaning', size: 2, cadence: 'biweekly', monthly: CLEANING_MONTHLY[2].biweekly, visits_per_month: expect.any(Number) },
      { service: 'lawn', size: 2, cadence: 'biweekly', monthly: BILLED_MONTHLY.lawn[2].biweekly, visits_per_month: expect.any(Number) },
    ]);
    expect('payload' in built && built.payload).toMatchObject({ first_name: 'Maria', last_name: 'Lopez', email: '', street: '7400 SW 120 St', zip: '33156', preferred_day: 'Tuesday', preferred_time: 'morning', cleaning_selected_size: '2', cleaning_bathrooms: 2 });
    expect(keys(p)).toEqual(['sms:reserve', 'owner:digest']);
  });
  it('moves a home up one size when it has more bathrooms than its size allows, as the reservation door does', () => {
    const built = buildMapPlan(call(RESERVE.map(l => l.startsWith('Bathrooms') ? 'Bathrooms: 3' : l)));
    expect(linesOf(built)[0]).toMatchObject({ size: 3, monthly: CLEANING_MONTHLY[3].biweekly });
    expect('payload' in built && built.payload.cleaning_selected_size).toBe('2');
  });
  it('sizes from bedrooms when square feet are not given', () => {
    const built = buildMapPlan(call(RESERVE.map(l => l.startsWith('Home size') ? 'Home size: 3 bedrooms' : l)));
    expect(linesOf(built)[0].size).toBe(2);
  });
  it.each([['Bathrooms', 'bathrooms'], ['Home size', 'home size'], ['Lawn size', 'lawn size'], ['How often', 'how often'], ['Address', 'street address'], ['Reserve', 'caller YES to saving the spot'], ['Services', 'service (cleaning or lawn)']])('never guesses a missing %s: plan link to the caller and an urgent flag for the owner', (label, name) => {
    const p = call(without(label));
    const built = buildMapPlan(p);
    expect(built.ok).toBe(false);
    expect(missing(built)).toContain(name);
    expect(keys(p)).toEqual(['sms:plan_link', 'owner:urgent']);
  });
  it('a home needing a walkthrough is not reserved automatically', () => {
    const built = buildMapPlan(call(RESERVE.map(l => l.startsWith('Home size') ? 'Home size: 9,000 sq ft' : l)));
    expect(missing(built)).toContain('custom quote (walkthrough needed)');
  });
  it('one action per call: the plan never repeats a key', () => {
    for (const p of [call(RESERVE), call(without('Bathrooms')), call(RESERVE.map(l => l.startsWith('Category') ? 'Category: SIGNUP' : l))]) {
      const k = keys(p, true); expect(new Set(k).size).toBe(k.length); expect(k.filter(x => x.startsWith('sms:') && !x.includes('reminder'))).toHaveLength(1);
    }
  });
});

describe('MAP speed-to-lead follow-up', () => {
  const signup = (cat: string, extra: string[] = []) => call(['Caller: Maria Lopez', 'Phone: 305-555-0100', 'ZIP: 33183', 'Service: cleaning', `Category: ${cat}`, 'Message: asked about price', ...extra]);
  it.each(['SIGNUP', 'PRICING', 'FAQ NOT ANSWERED', 'FAQ', 'WANTS THE LINK', 'LINK'])('%s in area gets exactly one follow-up text', c => expect(keys(signup(c))).toEqual(['sms:followup', 'owner:digest']));
  it('gives one "from" price per service, the entry price or the known size\'s once-a-month price, never a range', () => {
    expect(mapPriceRange(signup('SIGNUP'), false)).toBe(`House Cleaning: from $${CLEANING_MONTHLY[1].monthly}/mo.`);
    expect(mapPriceRange(signup('SIGNUP', ['Home size: 1800 sq ft', 'Bathrooms: 2']), false)).toBe(`House Cleaning: from $${CLEANING_MONTHLY[2].monthly}/mo.`);
    expect(mapPriceRange({ ...signup('SIGNUP'), services: ['detailing'] }, false)).toContain('Car care: from $89/mo.');
  });
  it('a YES reply counts once, and only after a text went out for that call', () => {
    for (const y of ['YES', 'yes.', 'Sí', 'SI', ' Yes! ']) expect(isYesReply(y)).toBe(true);
    for (const n of ['yes please call me at 5', 'no', 'STOP', 'si quiero saber el precio']) expect(isYesReply(n)).toBe(false);
    const sent = { channel: 'sms', kind: 'followup', state: 'accepted' };
    expect(yesEligible([sent])).toBe(true);
    expect(yesEligible([{ ...sent, state: 'canceled' }])).toBe(false);
    expect(yesEligible([{ ...sent, state: 'simulated' }])).toBe(false);
    expect(yesEligible([sent, { channel: 'sms', kind: 'reserve_yes', state: 'accepted' }])).toBe(false);
    expect(yesEligible([{ channel: 'owner', kind: 'digest', state: 'accepted' }])).toBe(false);
  });
});

describe('MAP out-of-area callers', () => {
  const out = call(['Caller: Ana Ruiz', 'Phone: 305-555-0101', 'ZIP: 33143', 'Service: lawn', 'Category: RESERVE', 'Message: wants lawn']);
  it('go to the waitlist with one polite text, never a reservation', () => {
    expect(isOutOfArea(out)).toBe(true);
    expect(keys(out)).toEqual(['sms:waitlist', 'owner:digest']);
    expect(mapLeadText('waitlist', out, '')).toContain("We do not serve ZIP 33143 yet. Would you like us to add you to our interest list for it?");
    expect(mapLeadText('waitlist', out, '')).not.toContain("You're on our interest list");
  });
  it('ask a caller only for the details MAP did not collect', () => {
    expect(missingList({ caller: 'Ana Ruiz', address: '1 Main St', email: '', zip: '33156' }, false)).toBe('your email');
    expect(missingList({ caller: 'Ana', address: '', email: 'a@b.co', zip: '33156' }, false)).toBe('your full name and your service address');
    expect(missingList({ caller: 'Ana', address: '', email: '', zip: '33156' }, true)).toBe('tu nombre completo, la dirección del servicio y tu correo');
    expect(mapLeadText('waitlist', out, '')).not.toContain('http');
  });
  it('a missing ZIP is not treated as out of area', () => {
    const p = call(['Caller: Ana Ruiz', 'Phone: 305-555-0101', 'Service: lawn', 'Category: SIGNUP', 'Message: price']);
    expect(isOutOfArea(p)).toBe(false);
    expect(keys(p)).toEqual(['sms:followup', 'owner:digest']);
  });
});

describe('MAP texts are held back when they must be', () => {
  it('test rows never send, and nothing sends while replies are off', () => {
    expect(gate({ isTest: true })).toBe('simulate');
    expect(gate({ enabled: false })).toBe('off');
  });
  it('STOP, candidates and unconsented marketing are never texted', () => {
    expect(gate({ stopped: true })).toBe('skip_stop');
    expect(gate({ candidate: true })).toBe('skip_candidate');
    expect(gate({ category: 'PRO' })).toBe('skip_candidate');
    expect(gate({ marketing: true })).toBe('skip_no_consent');
  });
  it('quiet hours and Sundays park the text instead of sending it', () => {
    const at = (iso: string) => gate({ windowOpen: isWindowOpen(new Date(iso)) });
    expect(at('2026-12-11T19:00:00Z')).toBe('send');   // Friday 2:00 PM ET
    expect(at('2026-12-12T02:30:00Z')).toBe('queue');  // Friday 9:30 PM ET
    expect(at('2026-12-13T19:00:00Z')).toBe('queue');  // Sunday 2:00 PM ET
  });
});

describe('MAP customer copy rules', () => {
  const all = mapLeadPreviews().flatMap(p => [p.en, p.es]);
  const old = ['waitlist', 'cancel', 'complaint', 'signup', 'convert', 'billing', 'reschedule', 'reminder'].flatMap(k => [mapReply(k, '', false).text, mapReply(k, '', true).text]);
  it('renders every new text in English and Spanish', () => expect(all).toHaveLength(12));
  it('every text opens with the same greeting and signature, with or without a first name', () => {
    for (const p of mapLeadPreviews()) {
      expect(p.en.startsWith('Hi Maria! Tidy Customer Care, ')).toBe(true);
      expect(p.es.startsWith('¡Hola Maria! Tidy Customer Care, ')).toBe(true);
    }
    const anon = (language: 'en' | 'es') => ({ caller: '', phone: '+13055550100', email: '', address: '', zip: '33156', reason: '', message: '', category: 'SIGNUP', service: 'cleaning', services: ['cleaning'], language, confidence: .9, plan: {} }) as never;
    for (const k of ['followup', 'reserve', 'plan_link', 'waitlist', 'yes_ack'] as const) {
      expect(mapLeadText(k, anon('en'), 'https://jointidy.co/x').startsWith('Hi! Tidy Customer Care, ')).toBe(true);
      expect(mapLeadText(k, anon('es'), 'https://jointidy.co/x').startsWith('¡Hola! Tidy Customer Care, ')).toBe(true);
    }
  });
  it('never shows a monthly-to-weekly price range', () => {
    for (const t of all) expect(t).not.toMatch(/\$\d[\d,]*\s*[-–]\s*\$?\d/);
    const sized = mapLeadPreviews().find(p => p.key === 'followup_sized')!;
    expect(sized.en).toContain(`House Cleaning: from $${CLEANING_MONTHLY[2].monthly}/mo. Lawn Care: from $`);
    expect(sized.es).toContain(`desde $${CLEANING_MONTHLY[2].monthly}/mes`);
  });
  it('is signed by Tidy Customer Care and never names a person', () => {
    for (const t of all) expect(t).toMatch(/Tidy Customer Care/);
    for (const t of [...all, ...old]) expect(t).not.toMatch(/Justin/i);
  });
  it('uses only (786) 829-1141, no banned words and no start day', () => {
    for (const t of all) {
      for (const phone of t.match(/\(?\d{3}\)?[ -]\d{3}-\d{4}/g) ?? []) expect(phone).toBe('(786) 829-1141');
      expect(t).not.toMatch(/\b(new|launching|best|easy|cheaper|nuevo|fácil)\b|#1/i);
      expect(t.replace(/January 11\b|11 de enero\b/g, '')).not.toMatch(/\b(January|enero|Dec|dic)\w* \d{1,2}\b|\b\d{1,2} de (enero|diciembre)\b/i);
      expect(t).toMatch(/STOP/);
    }
  });
  it('Spanish uses tú and "grama"', () => {
    for (const t of mapLeadPreviews().map(p => p.es)) { expect(t).not.toMatch(/\busted\b|césped|jardín|\bsu (plan|lugar|llamada)\b/i); }
    expect(mapLeadPreviews().find(p => p.key === 'reserve')!.es).toContain('Cuidado de la grama');
  });
  it('the saved-spot text states the plan, each monthly price and the total', () => {
    const p = call(RESERVE), built = buildMapPlan(p);
    const text = mapLeadText('reserve', p, 'https://jointidy.co/reserve/confirm/phone/x', linesOf(built));
    expect(text).toContain('House Cleaning, every 2 weeks: $348/mo. Lawn Care, every 2 weeks: $120/mo. Total $468/mo.');
    expect(text).toContain('https://jointidy.co/reserve/confirm/phone/x');
  });
});
