import { describe, expect, it, vi } from 'vitest';
import {
  type MemberFacts, decideGift, decideStep, eventFor, expansionFlags, giftTokens, landingUrl, marketingGap, offerFor, pickChannel, recommend, stepTokens, stopReason, visitEmailChoice,
  type BrevoMap, mailParams, oldGiftEmailStops, OLD_GIFT_TITLE, pickTemplate, templateMatrix,
} from '../../supabase/functions/_shared/member-expansion';
import { expansionMail, gateMarketingRow, journeySpacingHolds, runExpansion } from '../../supabase/functions/_shared/member-expansion-run';
import { brandHostedTemplate, isTidyEmailCompliant } from '../../supabase/functions/_shared/email-brand';
import { sendBrevoEmail } from '../../supabase/functions/_shared/brevo-send';
import { readFileSync, readdirSync } from 'node:fs';
import { monthlyPrice } from '../../supabase/functions/_shared/pricing-canon';

vi.stubGlobal('Deno', { env: { get: () => undefined } });
const NOW = new Date('2027-03-01T15:00:00Z');
const ago = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const facts = (o: Partial<MemberFacts> = {}): MemberFacts => ({
  isTest: false, active: true, paused: false, canceling: false, paid: true, yearly: false, services: ['cleaning'], servicesAtStart: null, addedSinceFirstVisit: false,
  completedVisits: [ago(6)], lowRating: false, openFollowup: false, openIssue: false, unsubscribed: false, smsStopped: false, email: 'a@b.co', phone: '+13055550100',
  smsMarketingConsent: false, marketingSentAt: [], stepsSent: [], interest: [], readyServices: ['cleaning', 'lawn', 'detailing'], ...o,
});
const reason = (o: Partial<MemberFacts>) => { const d = decideStep(facts(o), NOW); return d.action === 'send' ? `send:${d.step}` : d.reason; };

describe('switches', () => {
  it('are off unless literally true', () => {
    const off = { promo_enabled: false, first_visit_v2_enabled: false, monthly_gift_enabled: false };
    expect(expansionFlags(null)).toEqual(off);
    expect(expansionFlags({ promo_enabled: 'true', monthly_gift_enabled: 1 })).toEqual(off);
  });
});

describe('eligibility', () => {
  it('sends to a real paying member with a clean first visit', () => expect(reason({})).toBe('send:day5'));
  it.each<[string, Partial<MemberFacts>]>([
    ['test_record', { isTest: true }], ['not_paid', { paid: false }], ['low_rating', { lowRating: true }], ['rating_followup_open', { openFollowup: true }],
    ['open_issue', { openIssue: true }], ['unsubscribed', { unsubscribed: true }], ['no_completed_visit', { completedVisits: [] }], ['has_all_services', { services: ['cleaning', 'lawn', 'detailing'] }],
    ['yearly_plan', { yearly: true }],
  ])('blocks: %s', (why, o) => expect(reason(o)).toBe(why));
});

describe('stop rules', () => {
  it.each<[string, Partial<MemberFacts>]>([
    ['service_added', { services: ['cleaning', 'lawn'], servicesAtStart: ['cleaning'], completedVisits: [ago(17), ago(3)], stepsSent: ['day5'] }],
    ['service_added', { services: ['cleaning', 'lawn'], addedSinceFirstVisit: true }],
    ['canceled', { canceling: true }], ['canceled', { canceling: true, active: false }], ['paused', { paused: true }], ['unsubscribed', { unsubscribed: true }], ['stop', { smsStopped: true }],
  ])('ends the journey: %s', (why, o) => { const d = decideStep(facts(o), NOW); expect(d).toMatchObject({ action: 'ended', reason: why }); });
});

describe('timing', () => {
  it('uses days 5, 16 and 30 to 45', () => {
    const at = (d: number) => reason({ completedVisits: [ago(d), ago(1)] });
    expect([4, 5, 15, 16, 29, 30, 45].map(at)).toEqual(['before_day_5', 'send:day5', 'send:day5', 'send:day16', 'send:day16', 'send:day30', 'send:day30']);
    expect(at(46)).toBe('past_day_45');
  });
  it('day 30 needs a second completed visit', () => expect(reason({ completedVisits: [ago(31)] })).toBe('needs_second_visit'));
  it('never repeats a step or passes three', () => {
    expect(reason({ stepsSent: ['day5'] })).toBe('already_sent');
    expect(reason({ completedVisits: [ago(40), ago(9)], stepsSent: ['day5', 'day16', 'day30'] })).toBe('three_sent');
  });
});

describe('7-day spacing', () => {
  it('counts any marketing send, before or after', () => {
    expect(marketingGap(NOW, [ago(6.9)]).ok).toBe(false);
    expect(marketingGap(NOW, [ago(-3)]).ok).toBe(false);
    expect(marketingGap(NOW, [ago(7), ago(30)]).ok).toBe(true);
  });
  it('waits after an existing marketing email, and ends when pushed past day 45', () => {
    expect(decideStep(facts({ marketingSentAt: [ago(2)] }), NOW)).toMatchObject({ action: 'wait', reason: 'marketing_spacing', until: ago(-5) });
    expect(reason({ completedVisits: [ago(42), ago(20)], marketingSentAt: [ago(2)] })).toBe('pushed_past_day_45');
  });
});

describe('channel', () => {
  it('is email whenever there is an email, and texts need the promotional consent', () => {
    expect(pickChannel(facts({ smsMarketingConsent: true }))).toBe('email');
    expect(pickChannel(facts({ email: null }))).toBeNull();
    expect(pickChannel(facts({ email: null, smsMarketingConsent: true }))).toBe('sms');
    expect(reason({ email: null })).toBe('no_allowed_channel');
  });
  it('uses separate events per channel', () => expect([eventFor('day5', 'email'), eventFor('day5', 'sms')]).toEqual(['EXPANSION_DAY5', 'EXPANSION_DAY5_SMS']));
});

describe('recommendation and capacity', () => {
  it('follows interest first, then the default pair', () => {
    expect(recommend(['cleaning'], [])).toBe('lawn'); expect(recommend(['lawn'], [])).toBe('cleaning'); expect(recommend(['detailing'], [])).toBe('cleaning');
    expect(recommend(['cleaning'], ['detailing'])).toBe('detailing'); expect(recommend(['cleaning'], ['cleaning'])).toBe('lawn'); expect(recommend(['cleaning', 'lawn'], [])).toBe('detailing');
  });
  it('skips, without a substitute, when no cleared Pro covers the ZIP', () => expect(decideStep(facts({ readyServices: ['detailing'] }), NOW)).toMatchObject({ action: 'skip', reason: 'no_cleared_pro:lawn' }));
});

describe('price', () => {
  it('comes from the rate card for a known size, in the rhythm the member already has', () => {
    expect(offerFor('lawn', { lawnSqft: 3000 }, null, 'biweekly')).toEqual({ service: 'lawn', cadence: 'biweekly', size: 1, monthly: monthlyPrice('lawn', 1, 'biweekly') });
    expect(offerFor('cleaning', { cleaningVerifiedSize: 4 }, 'monthly', 'weekly').monthly).toBe(monthlyPrice('cleaning', 4, 'monthly'));
    expect(offerFor('detailing', { vehicleClass: 'suv' }, null, 'weekly')).toMatchObject({ cadence: 'monthly', monthly: 105 });
  });
  it('shows no figure for an unknown size and sends them to see it', () => {
    for (const o of [offerFor('lawn', {}, null, 'monthly'), offerFor('lawn', { lawnSqft: 20000 }, null, 'monthly'), offerFor('cleaning', { cleaningVerifiedSize: null }, null, null)]) expect(o.monthly).toBeNull();
    const t = stepTokens({ lang: 'en', services: ['cleaning'], offer: offerFor('lawn', {}, null, 'monthly'), currentMonthly: 139, link: 'x', step: 'day30' });
    expect(t.cta_label).toBe('See my exact price'); expect(t.price_block).not.toContain('$'); expect(t.total).toBeUndefined();
    expect(landingUrl('day30', 'lawn')).toContain('add=lawn&utm_source=tidy&utm_medium=email&utm_campaign=member_expansion&utm_content=day30');
  });
  it('adds the real current price and the offer, and names both gifts for a third service', () => {
    const t = stepTokens({ lang: 'es', services: ['cleaning', 'lawn'], offer: offerFor('detailing', { vehicleClass: 'sedan' }, null, null), currentMonthly: 200, link: 'x', step: 'day30' });
    expect(t.total).toBe('$289'); expect(t.price_block).toContain('dos extras'); expect(t.third_line).toContain('pasa a ser dos extras premium sin costo');
    expect(JSON.stringify(t)).not.toMatch(/césped|jardín/);
  });
});

describe('first visit email', () => {
  const on = { enabled: true, templateReady: true, isTest: false, firstCompleted: true, ratingToken: 't' };
  it('replaces the rating email on the first visit only; one result means never both', () => {
    expect(visitEmailChoice(on)).toBe('first_visit');
    for (const o of [{ enabled: false }, { firstCompleted: false }, { templateReady: false }, { ratingToken: null }, { isTest: true }]) expect(visitEmailChoice({ ...on, ...o })).toBe('rating');
  });
});

describe('monthly gift', () => {
  const two = facts({ services: ['cleaning', 'lawn'] }), open = (n: number) => Array.from({ length: n }, (_, i) => ({ slot: i + 1, status: 'available' }));
  it('goes once a cycle and says one or two', () => {
    expect(decideGift(two, open(1), false, NOW)).toEqual({ action: 'send', count: 1 });
    expect(decideGift(two, open(2), false, NOW)).toEqual({ action: 'send', count: 2 });
    expect(decideGift(two, open(1), true, NOW)).toMatchObject({ reason: 'already_sent_this_cycle' });
    expect(giftTokens(2, 'en', '').is_are).toBe('are'); expect(giftTokens(1, 'es', '').gift_phrase).toBe('tu extra premium sin costo');
  });
  it('is held after redemption and for one-service members', () => {
    expect(decideGift(two, [{ slot: 1, status: 'redeemed' }], false, NOW)).toMatchObject({ reason: 'gift_already_used' });
    expect(decideGift(two, [{ slot: 1, status: 'chosen' }, { slot: 2, status: 'available' }], false, NOW)).toEqual({ action: 'send', count: 1 });
    expect(decideGift(facts(), open(1), false, NOW)).toMatchObject({ reason: 'needs_two_services' });
  });
});

// A tiny stand-in for the database: tables in, chained filters ignored except eq/in, every write recorded.
function fakeDb(tables: Record<string, Record<string, unknown>[]>, claimTaken = false) {
  const writes: string[] = [];
  const from = (t: string) => {
    let rows = tables[t] ?? [], single = false, error: unknown = null;
    const q: Record<string, unknown> = {
      eq: (k: string, v: unknown) => { rows = rows.filter((r) => !(k in r) || r[k] === v); return q; },
      in: (k: string, v: unknown[]) => { rows = rows.filter((r) => !(k in r) || v.includes(r[k])); return q; },
      single: () => { single = true; return q; }, maybeSingle: () => { single = true; return q; },
      insert: () => { writes.push(`insert:${t}`); if (claimTaken) error = { code: '23505', message: 'dup' }; rows = [{ id: 'log1' }]; return q; },
      update: () => { writes.push(`update:${t}`); return q; }, delete: () => { writes.push(`delete:${t}`); return q; },
      then: (ok: (v: unknown) => unknown) => ok({ data: single ? rows[0] ?? null : rows, error }),
    };
    for (const k of ['select', 'not', 'is', 'gt', 'gte', 'order', 'limit', 'ilike', 'like', 'neq']) q[k] = () => q;
    return q;
  };
  return { writes, from, rpc: async (n: string) => { writes.push(`rpc:${n}`); return { data: n === 'launch_conversion_open' ? true : n === 'lifecycle_contact_for_user' ? 'c1' : { event_id: 'e1', messages: [{}] }, error: null }; }, auth: { admin: { getUserById: async () => ({ data: { user: { email: 'real@member.co' } } }) } } };
}
const flag = (on: boolean) => ({ app_settings: [{ key: 'member_expansion', value: { promo_enabled: on } }] });
const world = (live: boolean) => {
  const iso = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
  const pro = { id: 'a1', contractor_id: 'p1', service: 'lawn', contracts_signed: true, w9_status: 'complete', bg_check_status: 'clear', coi_review_status: 'approved', badge_status: 'active', training_passed: true, available_minutes_week: 600, start_date: '2026-01-01', gate_confirmations: { owner_ready_at: iso(9) } };
  return {
    ...flag(true), lifecycle_event_rules: [{ event: 'EXPANSION_DAY5', live, templates: ['expansion_day5_email'] }], lifecycle_templates: [{ key: 'expansion_day5_email', active: true }],
    subscriptions: [{ user_id: 'u1', status: 'active', is_test: false, is_sample: false, services: ['cleaning'], created_at: iso(30), first_charge_at: iso(5), monthly_total_cents: 13900, plan_lines: [{ service: 'cleaning', cadence: 'biweekly', monthly_cents: 13900 }] }],
    pro_pay_profiles: [{ applicant_id: 'a1' }], applicants: [pro], pro_day_claims: [{ pro_user_id: 'p1', service: 'lawn', zip: '33156', status: 'active' }],
    profiles: [{ language: 'en', zip: '33156' }], jobber_visits: [{ completed_at: iso(6), is_test: false }], contacts: [{ id: 'c1', user_id: 'u1', email: 'real@member.co', email_marketing: true }],
  };
};

describe('running it', () => {
  it('does nothing while the switch is off', async () => { const db = fakeDb(flag(false)); expect(await runExpansion(db)).toEqual({ queued: 0, checked: 0 }); expect(db.writes).toEqual([]); });
  it('still sends nothing until the lifecycle rule is on too', async () => { const db = fakeDb(world(false)); expect(await runExpansion(db)).toEqual({ queued: 0, checked: 1 }); expect(db.writes.filter((w) => /insert|dispatch/.test(w))).toEqual([]); });
  it('queues one event through the lifecycle engine', async () => { const db = fakeDb(world(true)); expect(await runExpansion(db)).toEqual({ queued: 1, checked: 1 }); expect(db.writes.filter((w) => w === 'rpc:lifecycle_dispatch_internal')).toHaveLength(1); });
  it('a step already claimed is never queued again', async () => { const db = fakeDb(world(true), true); expect((await runExpansion(db)).queued).toBe(0); expect(db.writes).not.toContain('rpc:lifecycle_dispatch_internal'); });
});

describe('right before sending', () => {
  const on = expansionFlags({ promo_enabled: true }), off = expansionFlags(null);
  const mine = { marketing: true, template_key: 'expansion_day5_email', channel: 'email', id: 'q1', tokens: { expansion_user: 'u1', expansion_id: 'l1' } };
  const existing = ['review_request_email', 'referral_email', 'winback_email30', 'winback_email90', 'cold_email45d', 'cold_email90d', 'skip_pattern_email', 'retention_3m_email', 'retention_6m_email'];
  const journey = { member_expansion_log: [{ user_id: 'u1', step: 'day5', event_id: 'e1', created_at: ago(2), offered_service: 'lawn', id: 'l1', services_before: ['cleaning'] }], message_queue: [{ event_id: 'e1', status: 'sent', sent_at: ago(2) }] };
  it.each(existing)('%s waits 7 days after a journey email, and is untouched while the switch is off', async (template_key) => {
    const row = { marketing: true, template_key };
    expect(await gateMarketingRow(fakeDb(journey), row, { user_id: 'u1' }, on, NOW)).toEqual({ defer: ago(-5) });
    expect(await gateMarketingRow(fakeDb(journey), row, { user_id: 'u1' }, off, NOW)).toBeNull();
  });
  it('visit and payment messages are never held', async () => expect(await gateMarketingRow(fakeDb(journey), { marketing: false, template_key: 'visit_reminder_email' }, { user_id: 'u1' }, on, NOW)).toBeNull());
  it('older bundle asks are held only while promotions are on', async () => {
    expect(await journeySpacingHolds(fakeDb({ ...journey, ...flag(true) }), 'u1', NOW)).toBe(true);
    expect(await journeySpacingHolds(fakeDb({ ...journey, ...flag(false) }), 'u1', NOW)).toBe(false);
  });
  it('cancels a queued step when switched off, paused, or a text lacks promotional consent', async () => {
    expect(await gateMarketingRow(fakeDb(journey), mine, {}, off)).toEqual({ cancel: 'expansion switched off' });
    const w = { ...world(true), member_expansion_log: journey.member_expansion_log };
    expect(await gateMarketingRow(fakeDb(w), mine, {}, on)).toBeNull();
    expect(await gateMarketingRow(fakeDb({ ...w, subscriptions: [{ ...w.subscriptions[0], pause_collection: 'void' }] }), mine, {}, on)).toEqual({ cancel: 'journey stopped: paused' });
    const text = { ...mine, channel: 'sms', template_key: 'expansion_day5_text' };
    expect(await gateMarketingRow(fakeDb({ ...w, user_consents: [{ kind: 'sms', granted: true }] }), text, {}, on)).toEqual({ cancel: 'no promotional text consent' });
    expect(await gateMarketingRow(fakeDb({ ...w, user_consents: [{ kind: 'sms_marketing', granted: true }] }), text, {}, on)).toBeNull();
  });
});

it('stop reasons ignore nothing for a clean member', () => expect(stopReason(facts())).toBeNull());

describe('Brevo designs', () => {
  const dir = 'public/email/expansion/templates/', files = readdirSync(dir).filter((f) => f.endsWith('.html') && !f.includes('-swatch')).map((f) => f.slice(0, -5));
  const map: BrevoMap = { asset_base_url: 'https://assets.test', templates: Object.fromEntries(files.map((k, i) => [k, 72 + i])) };
  it('every member situation gets its own design, and every design is used', () => {
    const rows = templateMatrix(map);
    expect(rows.filter((r) => !r.id)).toEqual([]);
    expect(rows).toHaveLength(70); expect(new Set(rows.map((r) => r.id)).size).toBe(70); expect(rows.map((r) => r.key).sort()).toEqual([...files].sort());
  });
  it('uses English only when the Spanish one is missing, and nothing when neither exists', () => {
    const pick = { step: 'day5' as const, services: ['detailing', 'cleaning'] as const, recommended: 'lawn' as const };
    expect(pickTemplate(map, 'es', { ...pick, services: [...pick.services] })!.key).toBe('es-02-third-home-car-to-lawn');
    const { ['es-02-third-home-car-to-lawn']: _x, ...rest } = map.templates;
    expect(pickTemplate({ ...map, templates: rest }, 'es', { ...pick, services: [...pick.services] })!.key).toBe('en-02-third-home-car-to-lawn');
    expect(pickTemplate({ ...map, templates: {} }, 'es', { ...pick, services: [...pick.services] })).toBeNull();
    expect(pickTemplate(map, 'en', { step: 'gift', services: ['cleaning', 'lawn'], giftCount: 0 })).toBeNull();
    expect(pickTemplate(map, 'en', { step: 'day5', services: ['cleaning'], recommended: 'cleaning' })).toBeNull();
  });
  it('fills every field its design uses, in both languages', () => {
    for (const r of templateMatrix(map)) {
      const cur = Object.fromEntries(r.services.map((s) => [s, 100]));
      const p = mailParams({ lang: r.lang, assetBaseUrl: 'a', actionUrl: 'b', unsubscribeUrl: 'c', rateToken: 't', services: r.services, current: cur, currentTotal: 100 * r.services.length, offer: r.recommended ? offerFor(r.recommended, { cleaningVerifiedSize: 1, lawnSqft: 2000, vehicleClass: 'sedan' }, 'monthly', null) : null });
      for (const m of readFileSync(`${dir}${r.key}.html`, 'utf8').matchAll(/params\.(\w+)/g)) expect(p, `${r.key} ${m[1]}`).toHaveProperty(m[1]!);
    }
  });
  it('is never reframed by the sender', () => {
    for (const f of files) { const html = readFileSync(`${dir}${f}.html`, 'utf8'); expect(isTidyEmailCompliant(html)).toBe(true); expect(brandHostedTemplate(html, 'x').changed).toBe(false); }
  });
  it('shows prices only when every amount is real, in the reader\'s language', () => {
    const offer = offerFor('lawn', { lawnSqft: 2000 }, null, 'monthly'), lawn = monthlyPrice('lawn', 1, 'monthly')!;
    const base = { assetBaseUrl: 'a', actionUrl: 'b', unsubscribeUrl: 'c', services: ['cleaning' as const], current: { cleaning: 139 }, currentTotal: 139, offer };
    expect(mailParams({ ...base, lang: 'en' })).toMatchObject({ price_verified: true, home_monthly_display: '$139/mo', lawn_monthly_display: `$${lawn}/mo`, combined_monthly_display: `$${139 + lawn}/mo` });
    expect(mailParams({ ...base, lang: 'es' }).combined_monthly_display).toBe(`$${139 + lawn}/mes`);
    for (const o of [{ offer: { ...offer, monthly: null } }, { currentTotal: null }, { current: {} }, { currentTotal: 150 }]) { const p = mailParams({ ...base, lang: 'en', ...o }); expect(p.price_verified).toBe(false); expect(p).not.toHaveProperty('combined_monthly_display'); }
  });
  it('a queued row gets its design, or an error when none matches', async () => {
    const db = (templates: Record<string, number>) => fakeDb({ ...world(true), app_settings: [{ key: 'member_expansion_brevo', value: { templates, asset_base_url: 'https://assets.test' } }], member_expansion_log: [{ id: 'log1', step: 'day5', offered_service: 'lawn' }] });
    const row = { id: 'q1', tokens: { expansion_id: 'log1', expansion_user: 'u1' } };
    expect(await expansionMail(db(map.templates), row, { id: 'c1' })).toMatchObject({ templateId: map.templates['en-02-second-home-to-lawn'], params: { price_verified: false, unsubscribe_url: expect.stringContaining('lifecycle-unsubscribe?c=c1'), recommendation_url: expect.stringContaining('member-expansion?go=log1') } });
    expect(await expansionMail(db({}), row, { id: 'c1' })).toHaveProperty('error');
    expect(landingUrl('day5', 'lawn')).toContain('/dashboard/services?add=lawn&');
  });
});

describe('old gift email', () => {
  it('stops only once the new one is on, and the founding first-visit gift is untouched', () => {
    const f = (g: boolean) => ({ promo_enabled: true, first_visit_v2_enabled: true, monthly_gift_enabled: g }), n = { kind: 'free_addon_available', title: OLD_GIFT_TITLE };
    expect(oldGiftEmailStops(f(false), n)).toBe(false); expect(oldGiftEmailStops(f(true), n)).toBe(true);
    expect(oldGiftEmailStops(f(true), { ...n, title: 'A free add-on for your first visit' })).toBe(false);
  });
});

describe('a design that is still disabled in Brevo', () => {
  it('is reported as not sent, because Brevo accepts it and then drops it', async () => {
    const html = '{{ params.asset_base_url }} {{ params.unsubscribe_url }}', posts: string[] = [];
    const fetchImpl = (async (u: string, o?: RequestInit) => { if (o?.method === 'POST') posts.push(u); return new Response(JSON.stringify({ htmlContent: html, isActive: false })); }) as unknown as typeof fetch;
    expect(await sendBrevoEmail({ to: 'x@member.co', marketing: false, templateId: 75, apiKey: 'k', lovableApiKey: 'l', fetchImpl })).toMatchObject({ sent: false, reason: 'template_inactive' });
    expect(posts).toEqual([]);
  });
});
