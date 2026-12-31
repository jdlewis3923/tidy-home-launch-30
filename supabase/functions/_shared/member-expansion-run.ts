// Loads member facts, plans the expansion journey and guards it again at send time. All rules live in member-expansion.ts.
// Nothing here sends a promotion itself: it queues a lifecycle event, and lifecycle-tick stays the only sender.
import { sendBrevoEmail } from './brevo-send.ts';
import { isReady, readinessGates } from './workforce.ts';
import type { CanonService } from './pricing-canon.ts';
import {
  BREVO_KEY, type BrevoMap, type MailPick, mailParams, pickTemplate,
  EXPANSION_KEY, FIRST_VISIT_TEMPLATE, GIFT_EVENT, type ExpansionFlags, type Gift, type Lang, type MemberFacts, type SizeFacts, type Step,
  decideGift, decideStep, eventFor, converted, expansionFlags, giftTokens, isExpansionTemplate, landingUrl, marketingGap, offerFor, stepTokens, stopReason, visitEmailChoice,
} from './member-expansion.ts';

// deno-lint-ignore no-explicit-any
type DB = any;
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
const STEPS: Step[] = ['day5', 'day16', 'day30'];
const ymd = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(d);
const svc = (s: unknown): CanonService | null => {
  const v = String(s ?? '').toLowerCase();
  return v.startsWith('clean') ? 'cleaning' : v.startsWith('lawn') ? 'lawn' : ['detailing', 'car', 'car_care', 'shine'].includes(v) ? 'detailing' : null;
};
const svcs = (list: unknown): CanonService[] => [...new Set((Array.isArray(list) ? list : []).map(svc).filter((x): x is CanonService => !!x))];
const must = <T>(r: { data: T; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data; };

export async function loadFlags(db: DB): Promise<ExpansionFlags> {
  const { data } = await db.from('app_settings').select('value').eq('key', EXPANSION_KEY).maybeSingle();
  return expansionFlags(data?.value);
}

/** Services with a cleared Pro per ZIP: the workforce snapshot's own readiness gates, plus an active roster row and coverage there. */
export async function clearedServicesByZip(db: DB, now: Date): Promise<(zip: string | null) => CanonService[]> {
  const today = ymd(now);
  const [roster, attended, days, open, car] = await Promise.all([
    db.from('pro_pay_profiles').select('applicant_id').eq('active', true).eq('is_test', false).not('applicant_id', 'is', null),
    db.from('orientation_attendees').select('applicant_id').eq('attended', true),
    db.from('pro_day_claims').select('pro_user_id, service, zip').eq('status', 'active'),
    db.from('pro_availability').select('pro_user_id, service, zips').eq('active', true).not('confirmed_at', 'is', null),
    db.rpc('launch_conversion_open', { _scope: 'car' }),
  ]);
  const ids = (must(roster) as Row[]).map((r) => r.applicant_id);
  if (!ids.length) return () => [];
  const apps = must(await db.from('applicants').select('id, contractor_id, service, contracts_signed, w9_status, bg_check_status, checkr_report_status, coi_review_status, coi_general_liability_status, coi_expires_at, insurance_status, insurance_expires_at, badge_status, training_passed, available_minutes_week, start_date, gate_confirmations').in('id', ids).eq('is_test_row', false).not('contractor_id', 'is', null)) as Row[];
  const went = new Set((must(attended) as Row[]).map((a) => a.applicant_id));
  const ready = new Map<string, CanonService | null>(apps
    .filter((a) => String(a.start_date ?? '9999') <= today && isReady(readinessGates({ ...a, attended_orientation: went.has(a.id), owner_ready_at: a.gate_confirmations?.owner_ready_at ?? null }, today)))
    .map((a) => [a.contractor_id, svc(a.service)]));
  const cover = [...(must(days) as Row[]).map((d) => ({ ...d, zips: [d.zip] } as Row)), ...(must(open) as Row[])]
    .filter((c) => ready.has(c.pro_user_id) && ready.get(c.pro_user_id) === svc(c.service));
  return (zip) => svcs(cover.filter((c) => zip && (c.zips ?? []).includes(zip)).map((c) => c.service)).filter((s) => s !== 'detailing' || car.data === true);
}

export interface Member {
  facts: MemberFacts; contact: Row | null; lang: Lang; zip: string | null; sizes: SizeFacts; asked: Row; cadence: string | null;
  currentMonthly: number | null; /** Dollars a month per service held. */ current: Partial<Record<CanonService, number>>; monthlyCents: number; gifts: Gift[]; log: Row[]; period: string;
}

export async function loadMember(db: DB, userId: string, ready: (zip: string | null) => CanonService[], now: Date, skipQueueId?: string): Promise<Member> {
  const period = ymd(now).slice(0, 7);
  const [p, u, sub, jv, sv, rate, redo, issue, con, res, asks, gifts, log, bk] = await Promise.all([
    db.from('profiles').select('language, zip, phone, sms_opt_out').eq('user_id', userId).maybeSingle(),
    db.auth.admin.getUserById(userId),
    db.from('subscriptions').select('*').eq('user_id', userId).order('created_at'),
    db.from('jobber_visits').select('completed_at, is_test').eq('user_id', userId).eq('status', 'complete').is('deleted_at', null).not('completed_at', 'is', null),
    db.from('visits').select('completed_at, is_sample').eq('user_id', userId).eq('status', 'complete').eq('is_redo', false).not('completed_at', 'is', null),
    db.from('visit_ratings').select('rating, stars, needs_followup, resolved_at').eq('user_id', userId),
    db.from('redo_requests').select('status').eq('user_id', userId).in('status', ['open', 'scheduled']),
    db.from('map_issues').select('status').eq('member_id', userId).not('status', 'in', '(resolved,closed,done)'),
    db.from('contacts').select('*').eq('user_id', userId).order('created_at').limit(1).maybeSingle(),
    db.from('reservations').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    db.from('member_asks').select('kind, status, release_after').eq('user_id', userId).neq('status', 'skipped'),
    db.from('addon_entitlements').select('slot, status').eq('member_id', userId).eq('type', 'bundle_monthly').eq('period', period),
    db.from('member_expansion_log').select('*').eq('user_id', userId).order('created_at'),
    db.from('customer_bookings').select('service, created_at').eq('user_id', userId).order('created_at'),
  ]);
  for (const r of [p, sub, jv, sv, rate, redo, issue, con, res, asks, gifts, log, bk]) must(r);
  const email: string | null = u?.data?.user?.email ?? con.data?.email ?? null;
  const contact: Row | null = con.data ?? (email ? must(await db.from('contacts').select('*').ilike('email', email).limit(1).maybeSingle()) as Row | null : null);
  const subs = (sub.data as Row[]), live = subs.filter((s) => s.status === 'active');
  const testy = (live.length ? live : subs).some((s) => s.is_test || s.is_sample) || contact?.is_test === true || res.data?.is_test_row === true;
  const [inv, sup, tok, cons, mq] = await Promise.all([
    db.from('invoices').select('id').eq('user_id', userId).eq('status', 'paid').gt('amount_cents', 0).limit(1),
    email ? db.from('suppressed_emails').select('id').ilike('email', email).limit(1) : { data: [], error: null },
    email ? db.from('email_unsubscribe_tokens').select('id').ilike('email', email).not('used_at', 'is', null).limit(1) : { data: [], error: null },
    db.from('user_consents').select('granted').eq('user_id', userId).eq('kind', 'sms_marketing').order('created_at', { ascending: false }).limit(1).maybeSingle(),
    contact ? db.from('message_queue').select('id, status, sent_at, send_at').eq('contact_id', contact.id).eq('marketing', true).in('status', ['sent', 'sending', 'queued']) : { data: [], error: null },
  ]);
  for (const r of [inv, sup, tok, cons, mq]) must(r);
  const visits = ((jv.data as Row[]).length ? (jv.data as Row[]).filter((v) => testy || !v.is_test) : (sv.data as Row[]).filter((v) => testy || !v.is_sample)).map((v) => String(v.completed_at)).sort();
  const services = svcs(live.flatMap((s) => s.services ?? [])), first = visits[0] ?? null;
  const steps = (log.data as Row[]).filter((l) => STEPS.includes(l.step));
  const seen = new Set<string>();
  const addedLater = !!first && (subs.some((s) => s.status === 'active' && s.created_at > first)
    || (bk.data as Row[]).some((b) => { const fresh = !seen.has(b.service); seen.add(b.service); return fresh && b.created_at > first && services.includes(svc(b.service)!); }));
  const score = (r: Row) => Number(r.stars ?? r.rating ?? NaN);
  const main = live[0] ?? null, r = (res.data ?? {}) as Row, q = (r.quote ?? {}) as Row;
  const lines = (live.flatMap((s) => Array.isArray(s.plan_lines) ? s.plan_lines : []) as Row[]);
  const lineTotal = lines.reduce((t, l) => t + Number(l.monthly_cents ?? 0), 0), monthlyCents = live.reduce((t, s) => t + Number(s.monthly_total_cents ?? 0), 0);
  const lawnSure = r.lawn_verified_size || (Number(r.lawn_measure_confidence ?? 0) >= 0.8 && !r.lawn_measure_review);
  const interest = svcs([...(r.waitlist_services ?? []), ...(r.car_waiting ? ['detailing'] : [])]);
  return {
    contact, lang: String(p.data?.language ?? contact?.lang ?? 'en').trim() === 'es' ? 'es' : 'en', zip: p.data?.zip ?? r.zip ?? null, period,
    sizes: { cleaningVerifiedSize: r.cleaning_verified_size, lawnSqft: main?.lawn_measured_sqft ?? (lawnSure ? r.lawn_measured_sqft : null), vehicleClass: q.vehicleClass },
    asked: (q.frequencies ?? {}) as Row, cadence: (lines.find((l) => svc(l.service) !== 'detailing')?.cadence ?? main?.cadence ?? main?.frequency) || null,
    current: lines.reduce((o, l) => { const s = svc(l.service); return s ? { ...o, [s]: (o[s] ?? 0) + Number(l.monthly_cents ?? 0) / 100 } : o; }, {} as Partial<Record<CanonService, number>>),
    currentMonthly: lineTotal > 0 && lineTotal === monthlyCents ? monthlyCents / 100 : null, monthlyCents,
    gifts: gifts.data as Gift[], log: log.data as Row[],
    facts: {
      isTest: testy, active: !!live.length, paused: subs.some((s) => s.status === 'paused') || live.some((s) => s.pause_collection || (s.paused_until && s.paused_until > now.toISOString())),
      canceling: live.some((s) => s.cancel_at_period_end) || (!live.length && subs.some((s) => s.status === 'canceled')),
      paid: live.some((s) => s.first_charge_at) || !!(inv.data as Row[]).length, yearly: live.some((s) => s.billing_period === 'yearly'),
      services, servicesAtStart: steps.length ? svcs(steps[0]!.services_before) : null, addedSinceFirstVisit: addedLater, completedVisits: visits,
      lowRating: (rate.data as Row[]).some((x) => score(x) <= 3), openFollowup: (rate.data as Row[]).some((x) => x.needs_followup && !x.resolved_at),
      openIssue: !!(issue.data as Row[]).length || !!(redo.data as Row[]).length,
      unsubscribed: contact?.email_marketing === false || contact?.email_suppressed === true || !!(sup.data as Row[]).length || !!(tok.data as Row[]).length,
      smsStopped: contact?.sms_stopped === true || p.data?.sms_opt_out === true,
      email, phone: contact?.phone ?? p.data?.phone ?? null, smsMarketingConsent: cons.data?.granted === true,
      marketingSentAt: [contact?.last_marketing_sent_at, ...(mq.data as Row[]).filter((m) => m.id !== skipQueueId).map((m) => m.sent_at ?? m.send_at), ...(asks.data as Row[]).map((a) => a.release_after)].filter(Boolean),
      stepsSent: steps.map((l) => l.step as Step), interest, readyServices: ready(p.data?.zip ?? r.zip ?? null),
    },
  };
}

export async function loadBrevoMap(db: DB): Promise<BrevoMap> {
  const v = (must(await db.from('app_settings').select('value').eq('key', BREVO_KEY).maybeSingle()) as Row | null)?.value ?? {};
  return { templates: v.templates ?? {}, asset_base_url: String(v.asset_base_url ?? '') };
}

export const unsubscribeLink = (contactId: string) => `${Deno.env.get('SUPABASE_URL')}/functions/v1/lifecycle-unsubscribe?c=${contactId}`;

/** The designed Brevo email for a queued journey or gift row, from the member's facts right now. An error means the row must fail, never fall back to a plain email. */
export async function expansionMail(db: DB, row: Row, contact: Row, now = new Date()): Promise<{ templateId: number; params: Row } | { error: string }> {
  const { data: log } = await db.from('member_expansion_log').select('id, step, offered_service').eq('id', row.tokens?.expansion_id).maybeSingle();
  if (!log) return { error: 'expansion row without a record' };
  const [map, m] = await Promise.all([loadBrevoMap(db), loadMember(db, String(row.tokens.expansion_user), () => [], now, row.id)]);
  const gift = String(log.step).startsWith('gift'), rec = svc(log.offered_service), services = m.facts.services;
  const pick: MailPick = gift ? { step: 'gift', services, giftCount: Math.min(2, m.gifts.filter((g) => g.status === 'available').length) } : { step: log.step as Step, services, recommended: rec };
  const t = pickTemplate(map, m.lang, pick);
  if (!t || !map.asset_base_url) return { error: `no Brevo template for ${log.step}: ${services.join('+')}${rec ? ` to ${rec}` : ''} (${m.lang})` };
  const offer = !gift && log.step === 'day30' && rec ? offerFor(rec, m.sizes, m.asked[rec], m.cadence) : null;
  return { templateId: t.id, params: mailParams({ lang: t.key.startsWith('es-') ? 'es' : 'en', assetBaseUrl: map.asset_base_url, actionUrl: goLink(log.id), unsubscribeUrl: unsubscribeLink(contact.id), services, current: m.current, currentTotal: m.currentMonthly, offer }) };
}

const goLink = (id: string) => `${Deno.env.get('SUPABASE_URL')}/functions/v1/member-expansion?go=${id}`;

export type Plan = { user_id: string; test: boolean; lang: Lang; services: CanonService[]; what: string; action: string; reason?: string; channel?: string; service?: CanonService; tokens?: Row; monthly?: number | null; until?: string };

/** What each switched-on part would do for one member at this moment. Reads only. */
export function planMember(userId: string, m: Member, now: Date, flags: ExpansionFlags, allowTest = false, linkId = 'preview'): Plan[] {
  const base = { user_id: userId, test: m.facts.isTest, lang: m.lang, services: m.facts.services }, out: Plan[] = [];
  if (flags.promo_enabled) {
    const d = decideStep(m.facts, now, allowTest);
    if (d.action === 'send') {
      const offer = offerFor(d.service, m.sizes, m.asked[d.service], m.cadence);
      const tokens = stepTokens({ lang: m.lang, services: m.facts.services, offer, currentMonthly: m.currentMonthly, link: goLink(linkId), step: d.step });
      // The day-30 text quotes a total, so it only exists when that total is real.
      if (d.channel === 'sms' && d.step === 'day30' && !tokens.total) out.push({ ...base, what: d.step, action: 'skip', reason: 'sms_needs_verified_total' });
      else out.push({ ...base, what: d.step, action: 'send', channel: d.channel, service: d.service, monthly: offer.monthly, tokens });
    } else out.push({ ...base, what: d.step ?? 'journey', action: d.action, reason: d.reason, until: d.until });
  }
  if (flags.monthly_gift_enabled) {
    const g = decideGift(m.facts, m.gifts, m.log.some((l) => l.step === `gift:${m.period}`), now, allowTest);
    out.push(g.action === 'send' ? { ...base, what: `gift:${m.period}`, action: 'send', channel: 'email', tokens: giftTokens(g.count, m.lang, goLink(linkId)) } : { ...base, what: `gift:${m.period}`, action: 'skip', reason: g.reason });
  }
  return out;
}

/** Daily planning, called by lifecycle-tick. Does nothing at all unless a switch, its lifecycle rule and its template are all on. */
export async function runExpansion(db: DB, now = new Date()): Promise<{ queued: number; checked: number }> {
  const flags = await loadFlags(db);
  if (!flags.promo_enabled && !flags.monthly_gift_enabled) return { queued: 0, checked: 0 };
  const rules = new Map((must(await db.from('lifecycle_event_rules').select('event, live, templates').like('event', 'EXPANSION_%')) as Row[]).map((r) => [r.event, r]));
  const active = new Set((must(await db.from('lifecycle_templates').select('key').like('key', 'expansion_%').eq('active', true)) as Row[]).map((t) => t.key));
  const subs = must(await db.from('subscriptions').select('user_id').eq('status', 'active').eq('is_test', false).eq('is_sample', false).not('user_id', 'is', null)) as Row[];
  const ready = await clearedServicesByZip(db, now), users = [...new Set(subs.map((s) => String(s.user_id)))];
  let queued = 0;
  for (const user of users) {
    try {
      const m = await loadMember(db, user, ready, now);
      // First time we notice an added service after a message: that is the enrollment the message gets credit for.
      const open = m.log.some((l) => l.converted_at) ? [] : m.log.filter((l) => STEPS.includes(l.step));
      if (open.length && converted(m.facts)) await db.from('member_expansion_log').update({ converted_at: now.toISOString() }).eq('id', open[open.length - 1]!.id);
      for (const plan of planMember(user, m, now, flags)) {
        if (plan.action !== 'send') continue;
        const event = plan.what.startsWith('gift') ? GIFT_EVENT : eventFor(plan.what as Step, plan.channel as 'email' | 'sms'), rule = rules.get(event);
        if (!rule?.live || !(rule.templates as string[]).some((t) => active.has(t))) continue;
        // unique(user_id, step): the insert is the claim, whatever the channel.
        const { data: row, error } = await db.from('member_expansion_log').insert({ user_id: user, step: plan.what, channel: plan.channel, offered_service: plan.service ?? null, offered_price_cents: plan.monthly == null ? null : Math.round(plan.monthly * 100), services_before: m.facts.services, monthly_before_cents: m.monthlyCents }).select('id').single();
        if (error) { if (error.code !== '23505') console.error('[member-expansion] claim', error.message); continue; }
        try {
          const cid = must(await db.rpc('lifecycle_contact_for_user', { _user_id: user })) as string | null;
          if (!cid) throw new Error('no contact');
          await db.from('contacts').update({ lang: m.lang, ...(m.contact?.email ? {} : { email: m.facts.email }) }).eq('id', cid);
          const done = must(await db.rpc('lifecycle_dispatch_internal', { _contact_id: cid, _event: event, _key: `expansion:${user}:${plan.what}`, _tokens: { ...plan.tokens, link: goLink(row.id), expansion_id: row.id, expansion_user: user }, _at: now.toISOString() })) as Row;
          if (!done.messages?.length) throw new Error('nothing queued');
          await db.from('member_expansion_log').update({ event_id: done.event_id }).eq('id', row.id);
          queued++;
        } catch (e) {
          console.error('[member-expansion] dispatch', (e as Error).message);
          await db.from('member_expansion_log').delete().eq('id', row.id);
        }
      }
    } catch (e) { console.error('[member-expansion] member', (e as Error).message); }
  }
  return { queued, checked: users.length };
}

/** Last check before lifecycle-tick sends a marketing row. null = go ahead. Rows unrelated to this journey pass untouched while promotions are off. */
export async function gateMarketingRow(db: DB, row: Row, contact: Row, flags: ExpansionFlags, now = new Date()): Promise<{ cancel: string } | { defer: string } | null> {
  if (!row.marketing) return null;
  if (!isExpansionTemplate(row.template_key)) {
    if (!flags.promo_enabled || !contact.user_id) return null;
    const { data: mine } = await db.from('member_expansion_log').select('event_id').eq('user_id', contact.user_id).in('step', STEPS).not('event_id', 'is', null);
    if (!mine?.length) return null;
    const { data: sent } = await db.from('message_queue').select('sent_at').in('event_id', mine.map((x: Row) => x.event_id)).eq('status', 'sent');
    const gap = marketingGap(now, (sent ?? []).map((x: Row) => x.sent_at));
    return gap.ok === false ? { defer: gap.until.toISOString() } : null;
  }
  const user = String(row.tokens?.expansion_user ?? ''), gift = /gift/.test(row.template_key);
  if (!(gift ? flags.monthly_gift_enabled : flags.promo_enabled)) return { cancel: 'expansion switched off' };
  if (!user) return { cancel: 'expansion row without a member' };
  const { data: log } = await db.from('member_expansion_log').select('step, offered_service').eq('id', row.tokens.expansion_id).maybeSingle();
  if (!log) return { cancel: 'expansion row without a record' };
  const m = await loadMember(db, user, await clearedServicesByZip(db, now), now, row.id), f = m.facts;
  const stop = stopReason(f) ?? (gift ? null : converted(f) ? 'service_added' : null);
  if (stop) return { cancel: `journey stopped: ${stop}` };
  if (row.channel === 'sms' && !f.smsMarketingConsent) return { cancel: 'no promotional text consent' };
  if (gift && !m.gifts.some((g) => g.status === 'available')) return { cancel: 'gift already used' };
  if (!gift && !f.readyServices.includes(log.offered_service)) return { cancel: 'no cleared Pro' };
  const gap = marketingGap(now, f.marketingSentAt);
  if (gap.ok === false) {
    const first = Date.parse(f.completedVisits[0] ?? '');
    return !gift && gap.until.getTime() - first > 45 * 86_400_000 ? { cancel: 'pushed past day 45' } : { defer: gap.until.toISOString() };
  }
  return null;
}

/** For the older review and bundle asks: hold them while a journey email is less than 7 days old. Always false while promotions are off. */
export async function journeySpacingHolds(db: DB, userId: string, now: Date): Promise<boolean> {
  if (!(await loadFlags(db)).promo_enabled) return false;
  const { data } = await db.from('member_expansion_log').select('created_at').eq('user_id', userId).in('step', STEPS);
  return !marketingGap(now, (data ?? []).map((x: Row) => x.created_at)).ok;
}

/** The first-visit thank-you. null = not this visit, so the usual rating email goes out. A non-null result means that email must not be sent. */
export async function firstVisitThanks(db: DB, v: { user_id: string; id?: string | null }): Promise<{ sent: boolean; reason?: string } | null> {
  try {
    if (!(await loadFlags(db)).first_visit_v2_enabled) return null;
    const [t, site, job, con, p, u] = await Promise.all([
      db.from('lifecycle_templates').select('*').eq('key', FIRST_VISIT_TEMPLATE).eq('active', true).maybeSingle(),
      db.from('visits').select('id, rate_token, is_sample, service_type').eq('user_id', v.user_id).eq('status', 'complete').eq('is_redo', false).order('completed_at'),
      db.from('jobber_visits').select('id').eq('user_id', v.user_id).eq('status', 'complete').is('deleted_at', null).limit(1),
      db.from('contacts').select('is_test').eq('user_id', v.user_id).limit(1).maybeSingle(),
      db.from('profiles').select('language, first_name').eq('user_id', v.user_id).maybeSingle(),
      db.auth.admin.getUserById(v.user_id),
    ]);
    const visits = must(site) as Row[], only = visits.length === 1 && !(job.data ?? []).length ? visits[0]! : null, email = u?.data?.user?.email;
    const choice = visitEmailChoice({ enabled: true, templateReady: !!t.data, isTest: con.data?.is_test === true || only?.is_sample === true, firstCompleted: !!only && (!v.id || v.id === only.id), ratingToken: only?.rate_token });
    if (choice === 'rating' || !email) return null;
    const lang: Lang = String(p.data?.language ?? '').trim() === 'es' ? 'es' : 'en', service = svc(only!.service_type), map = await loadBrevoMap(db);
    const mail = service && map.asset_base_url ? pickTemplate(map, lang, { step: 'first_visit', services: [service] }) : null;
    // No matching design: the usual rating email goes out instead.
    if (!mail) { console.error('[member-expansion] no first-visit template', only!.service_type, lang); return null; }
    const cid = must(await db.rpc('lifecycle_contact_for_user', { _user_id: v.user_id })) as string | null;
    if (!cid) return null;
    const r = await sendBrevoEmail({ to: email, marketing: false, templateId: mail.id, params: mailParams({ lang: mail.key.startsWith('es-') ? 'es' : 'en', assetBaseUrl: map.asset_base_url, actionUrl: 'https://jointidy.co/account', unsubscribeUrl: unsubscribeLink(cid), rateToken: only!.rate_token }), tags: ['first-visit'], label: 'first-visit-thanks', idempotencyKey: `first-visit-thanks:${v.user_id}` });
    if (r.sent) await db.from('member_expansion_log').upsert({ user_id: v.user_id, step: 'first_visit', channel: 'email' }, { onConflict: 'user_id,step', ignoreDuplicates: true });
    return { sent: r.sent, reason: r.reason };
  } catch (e) {
    console.error('[member-expansion] first visit', (e as Error).message);
    return null;
  }
}
