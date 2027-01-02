import { REFERRAL_CODE_PATTERN } from '../_shared/referral-share.ts';
import { loadAvailability, availKey } from '../_shared/service-availability.ts';
import { appreciationLive } from '../_shared/appreciation.ts';
import { renderV3 } from '../_shared/email-v3-kinds.ts';
// Public: create (or update) a founding reservation. No card, no account, no Stripe.
// WRITE FIRST, NOTIFY SECOND: the row is saved and success returned before any
// email/SMS is attempted; a notification failure is logged for admin only.
import { nextdoorOn } from '../_shared/nextdoor-ask.ts';
import { splitFullName } from '../_shared/full-name.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { enforceRateLimit } from '../_shared/rate-limit.ts';
import { writeAlert } from '../_shared/alerts.ts';
import { partnerFor, heardFromSrc } from '../_shared/partners.ts';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { tidyEmailShell, TIDY_OWNER_EMAIL } from '../_shared/email-brand.ts';
import { queueSms, isWindowOpen, nextOpenWindow } from '../_shared/sms-window.ts';
import { toE164 } from '../_shared/member-followups.ts';
import { RESERVATION_ALERTS, RESERVABLE_SERVICES } from '../_shared/launch.ts';
import { loadLaunchConfig } from '../_shared/launch-config.ts';
import { groupsFor, verifyScopeAcceptance, scopeEmailHtml } from '../_shared/scope.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { esc, logEmail, reservationConfirmEmail, foundingConfirmEmail, reservationConfirmSms, svcLabel } from '../_shared/reservation-emails.ts';
import { CLEANING_MONTHLY, cleaningSizeFromRange, cleaningBand, type CleaningSize, type CanonCadence } from '../_shared/pricing-canon.ts';
import { reservationScopeRows, reservationEmailGifts } from '../_shared/reservation-email-v2.ts';
import { reservationEmailKey } from '../_shared/transactional-email-delivery.ts';
import { dayOffered, noDayChosen } from '../_shared/booking-day.ts';
import { newActivationToken, hashToken, activationUrl, ACTIVATION_TTL_DAYS } from '../_shared/account-activation.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Any day'] as const;

const Line = z.object({
  service: z.enum(RESERVABLE_SERVICES), size: z.union([z.number().int(), z.string().max(20)]).nullable(),
  cadence: z.string().max(20).nullable(), monthly: z.number().min(0).max(5000), visits_per_month: z.number().min(0).max(10),
});
const usPhone = (s: string) => { const d = s.replace(/\D/g, ''); return d.length === 10 || (d.length === 11 && d.startsWith('1')); };
const Body = z.object({
  first_name: z.string().trim().max(60).default(''), last_name: z.string().trim().max(60).default(''),
  // /founding sends one full-name field; it is split here on the last space.
  full_name: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().email().max(200), phone: z.string().trim().min(7).max(30).refine(usPhone, 'US mobile number required'),
  sms_consent: z.boolean().default(false),
  services: z.array(z.enum(RESERVABLE_SERVICES)).min(1).max(3),
  lines: z.array(Line).max(3), quote: z.record(z.unknown()),
  street: z.string().trim().min(3).max(200), city: z.string().trim().max(80).default(''),
  zip: z.string().trim().regex(/^\d{5}$/),
  preferred_day: z.union([z.enum(DAYS), z.literal('No preference')]).default('No preference'), preferred_time: z.enum(['morning', 'afternoon']),
  // Stage 2: alternate days the member can also do, how flexible they are, and what to do if their regular Pro is unavailable.
  appreciation_category: z.enum(['senior_55', 'veteran', 'active_duty']).optional(),
  alternate_days: z.array(z.enum(DAYS)).max(6).default([]), schedule_flexibility: z.enum(['exact', 'flexible', 'any']).optional(),
  absence_preference: z.enum(['ask', 'alternate', 'reschedule']).optional(),
  heard_from: z.enum(['door_hanger', 'google', 'nextdoor', 'facebook_instagram', 'referral', 'partner_location', 'other']).optional(), heard_other: z.string().trim().max(200).optional(),
  lang: z.enum(['en', 'es']).default('en'), is_test: z.boolean().optional(), internal: z.boolean().optional(),
  // /founding extras
  src: z.string().trim().max(60).optional(), session_id: z.string().trim().min(8).max(64).optional(),
  gift_addons: z.array(z.string().max(60)).max(2).default([]),
  website: z.string().max(200).optional(), // honeypot
  page: z.enum(['founding', 'builder']).default('builder'),
  scope_acceptance_ref: z.string().trim().max(80).optional(),
  spigot_at_parking: z.boolean().optional(),
  // County-records size estimate shown to the visitor (address-first sizing); stored with its source.
  size_estimate: z.record(z.unknown()).optional(),
  cleaning_selected_size: z.enum(['1','2','3','4','5','custom']).optional(),
  cleaning_selected_range: z.string().max(60).optional(),
  cleaning_bathrooms: z.number().min(0).max(30).optional(),
  cleaning_walkthrough_slot_id: z.string().uuid().optional(),
  // Meta browser/click ids so the server copy of the Lead event matches the browser's.
  meta: z.object({ fbp: z.string().max(200).optional(), fbc: z.string().max(500).optional(), url: z.string().max(500).optional() }).optional(),
  referred_by_code: z.string().trim().regex(REFERRAL_CODE_PATTERN).optional(),
});

async function serviceCount(svc: string) {
  const { count } = await admin.from('reservations').select('id', { count: 'exact', head: true }).neq('status', 'canceled').eq('is_test_row', false).contains('services', [svc]);
  return count ?? 0;
}

// deno-lint-ignore no-explicit-any
// Owner-approved live pipeline test: Tidy's own inbox + phone + first name "TEST…" → test row, real sends, [TEST] prefix.
/** The caller's verified user when the browser sent its own session (never the anon key). */
async function signedInUser(req: Request): Promise<{ id: string; email: string | null } | null> {
  const h = req.headers.get('Authorization') ?? '';
  const jwt = h.replace(/^Bearer\s+/i, '');
  if (!jwt || jwt === Deno.env.get('SUPABASE_ANON_KEY')) return null;
  const { data } = await admin.auth.getUser(jwt).catch(() => ({ data: { user: null } }));
  return data?.user ? { id: data.user.id, email: data.user.email ?? null } : null;
}
export function isLiveTestIdentity(email: string, phone: string, first: string) {
  return email.trim().toLowerCase() === 'hello@jointidy.co' && phone.replace(/\D/g, '').replace(/^1/, '') === '3052404465' && /^TEST/.test(first.trim());
}
async function notify(row: any, isUpdate: boolean, page: string, liveTest = false, accountUrl: string | null = null) {
  if (row.is_test_row && !liveTest) return;
  const T = liveTest ? '[TEST] ' : '';
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try { await fn(); } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error(`[reservation-submit] ${name} failed`, msg);
      await admin.from('integration_logs').insert({ source: 'internal', event: `reservation_submit.notify.${name.replace(/ /g, '_')}_failed`, status: 'error', error_message: msg, detail: { reservation_id: row.id } }).then(() => {}, () => {});
      await writeAlert(admin, { level: 'warning', category: 'reservations', title: `Reservation ${name} failed`, body: `${row.first_name} (${row.zip}) is saved, but the ${name} did not send: ${msg}`, action_label: 'Open reservations', action_url: '/admin/reservations', dedupe_key: `res_notify_${name}:${row.id}`, context: { reservation_id: row.id } });
    }
  };
  await step('member email', async () => {
    const monthlyLawn = (row.lines ?? []).some((l: { service: string; cadence: string | null }) => l.service === 'lawn' && l.cadence === 'monthly');
    const scopeHtml = await scopeEmailHtml(admin, groupsFor(row.services ?? []), row.lang === 'es' ? 'es' : 'en', { monthlyLawn }).catch(() => '');
    const cfg = await loadLaunchConfig(admin);
    const nextdoor = await nextdoorOn(admin).catch(() => false);
    const em = page === 'founding'
      ? foundingConfirmEmail({ ...(await reservationEmailGifts(admin,row)), account_url: accountUrl }, cfg, await reservationScopeRows(admin, row.services ?? []), row.partner_name ? { name: row.partner_name, creditCents: row.partner_credit_cents ?? 5000 } : null, row.referral_code, nextdoor, (row.waitlist_services ?? []).includes('detailing'))
      : reservationConfirmEmail(row, cfg, scopeHtml, row.referral_code, nextdoor);
    const sent = await sendBrevoEmail({ to: { email: row.email, name: row.first_name }, marketing: false, subject: T + em.subject, htmlContent: em.html, label: 'reservation-confirm', tags: ['reservation'], idempotencyKey: reservationEmailKey('confirm', row.id, row.email) });
    if (!sent.alreadySent) await logEmail(admin, page === 'founding' ? 'founding-reservation-confirm' : 'reservation-confirm', row.email, T + em.subject, sent, 'reservation-submit');
    if (!sent.sent) throw new Error(sent.reason ?? 'send failed');
  });
  await step('member text', async () => {
    const phone = toE164(row.phone);
    if (!phone || !row.sms_consent) return;
    const now = new Date();
    const r = await queueSms(admin, { to_phone_e164: phone, body: T + reservationConfirmSms(row.first_name, await loadLaunchConfig(admin), row.services ?? [], row.lang === 'es' ? 'es' : 'en', row.partner_name, row.referral_code), idempotency_key: `reservation_confirm:${row.id}:${row.update_count}`, template_name: 'reservation_confirm', triggered_by: 'reservation-submit' }, 'reservation_confirm', isWindowOpen(now) ? now : nextOpenWindow(now));
    if (!r.queued) throw new Error(String(r.error ?? 'queue failed'));
  });
  const lines = (row.lines ?? []) as Array<{ service: string; size: unknown; cadence: string | null; monthly: number }>;
  const summary = `${row.services.map(svcLabel).join(', ')}${(row.waitlist_services ?? []).includes('detailing') ? ' (car care FULL: car part on the priority list)' : ''} · ${row.zip} · ${row.preferred_day} ${row.preferred_time}${row.partner_name ? ` · ${row.partner_name} $${row.partner_credit_cents / 100} credit` : ''}${row.referred_by_code ? ` · referred by ${row.referred_by_code}` : ''}`;
  await step('owner email', async () => {
    const detail = lines.map((l) => `${esc(svcLabel(l.service))} · size ${esc(String(l.size))}${l.service !== 'detailing' && l.cadence ? ` · ${esc(l.cadence)}` : ''} · ${l.size === 'quote' ? 'CUSTOM QUOTE — price manually' : `$${Math.round(l.monthly)}/mo`}`).join('<br>');
    const subject = `${T}${isUpdate ? 'Updated' : 'New'} reservation — ${row.first_name} · ${summary}`;
    const sent = await sendBrevoEmail({ to: TIDY_OWNER_EMAIL, marketing: false, adminChannel: 'urgent', subject, label: 'reservation-owner',
      // Owner V3 mockup 00 (Dec 22 2026): the booking at a glance; contact details stay in a small note.
      htmlContent: renderV3('00', 'en', { subject, customer: `${row.first_name ?? ''} ${(row.last_name ?? '').slice(0, 1)}${row.last_name ? '.' : ''}`.trim(), plan: row.services.map(svcLabel).join(' + '), zip: String(row.zip ?? ''), price: row.custom_quote ? 'Custom quote' : `$${Math.round(row.monthly_cents / 100)}`, url: 'https://jointidy.co/admin/reservations',
        note_html: `<div style="font:500 16px/22px Montserrat,Arial,sans-serif;color:#5B6B8C">${isUpdate ? '<b>Updated reservation.</b> ' : ''}${esc(row.first_name)} ${esc(row.last_name)} · ${esc(row.email)} · ${esc(row.phone)}<br>${esc(row.street)} ${esc(row.zip)} · ${detail}<br>${row.founding ? 'FOUNDING' : 'standard terms'} · src ${esc(row.src ?? '—')} · lang ${esc(row.lang)}${row.gift_addons?.length ? `<br>Free add-on(s): ${esc(row.gift_addons.join(', '))}` : ''}${row.partner_name ? `<br><b>Partner: ${esc(row.partner_name)} — $${(row.partner_credit_cents / 100).toFixed(0)} member credit on first month (apply at conversion)</b>` : ''}</div>` }).html });
    await logEmail(admin, 'reservation-owner', TIDY_OWNER_EMAIL, subject, sent, 'reservation-submit');
    if (!sent.sent) throw new Error(sent.reason ?? 'send failed');
  });
  await step('workday entry', async () => {
    await admin.from('admin_workday_events').insert({ event_type: 'reservation_new', actor_type: 'customer', title: `${isUpdate ? 'Updated' : 'New'} reservation · ${row.first_name} ${row.last_name?.[0] ?? ''}.`, detail: summary + (row.custom_quote ? ' · custom quote needed' : ''), action_label: 'Open reservations', action_url: '/admin/reservations', metadata: { reservation_id: row.id, is_test: row.is_test_row } });
  });
  if (isUpdate || row.is_test_row) return;
  await step('hiring trigger', async () => {
    for (const s of row.services as string[]) {
      const total = await serviceCount(s);
      for (const a of RESERVATION_ALERTS) {
        if (total < a.at) continue;
        const key = `reservations_${a.key}:${s}`;
        const { count: exists } = await admin.from('admin_workday_events').select('id', { count: 'exact', head: true }).eq('event_type', 'reservation_threshold').eq('metadata->>key', key);
        if (exists) continue;
        const title = a.title(svcLabel(s).toLowerCase());
        await admin.from('admin_workday_events').insert({ event_type: 'reservation_threshold', actor_type: 'system', title, detail: `${total} ${svcLabel(s)} reservations.`, status: 'open', waiting_on_admin: true, action_label: 'Open Call Queue', action_url: '/admin/applicants', metadata: { key, service: s, count: total } });
        await writeAlert(admin, { level: 'action', category: 'hiring', title, body: `${total} ${svcLabel(s)} reservations. Ten reservations is roughly five paid homes after conversion.`, action_label: 'Open Call Queue', action_url: '/admin/applicants', dedupe_key: key, context: { service: s, count: total } });
      }
    }
  });
}

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
  // Speed: the rate-limit check starts now and is awaited together with the other pre-write reads (one round trip, not four).
  const limiting = enforceRateLimit(req, { bucket: 'reservation-submit', limit: 6, windowSeconds: 3600 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ ok: false, error: 'invalid_body', details: parsed.error.flatten().fieldErrors }, 400);
  const b = parsed.data;
  if (b.full_name) { const n = splitFullName(b.full_name); b.first_name = n.first.slice(0, 60); b.last_name = n.last.slice(0, 60); }
  if (!b.first_name) return jsonResponse({ ok: false, error: 'invalid_body', details: { first_name: ['Required'] } }, 400);
  const liveTest = isLiveTestIdentity(b.email, b.phone, b.first_name);
  // The owner's own devices send internal=true: saved as a test row, so it is never counted, alerted or sent to Meta.
  if (liveTest || b.internal) b.is_test = true;
  else if (b.is_test) {
    const auth = await requireServiceOrAdmin(req);
    if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
  }
  // Honeypot: bots get a convincing success and nothing is written or counted.
  if (b.website && b.website.trim()) return jsonResponse({ ok: true, id: null, updated: false, founding: true });

  const services = Array.from(new Set(b.services));
  // Car Care is bookable only while the owner's switch is on (app_settings.car_booking_enabled).
  const lines = b.lines.filter((l) => services.includes(l.service));
  const clean = lines.find(l => l.service === 'cleaning');
  if (clean && b.cleaning_selected_size) {
    const selected = b.cleaning_selected_size === 'custom' ? 'quote' : Number(b.cleaning_selected_size) as CleaningSize;
    if (selected !== 'quote' && b.cleaning_bathrooms == null) return jsonResponse({ ok: false, error: 'cleaning_bathrooms_required' }, 400);
    const actual = cleaningSizeFromRange(selected, b.cleaning_bathrooms ?? 0);
    if (actual !== 'quote' && !['monthly','biweekly','weekly'].includes(clean.cadence ?? '')) return jsonResponse({ ok: false, error: 'invalid_cleaning_cadence' }, 400);
    if (clean.size !== actual || (actual !== 'quote' && clean.monthly !== CLEANING_MONTHLY[actual][clean.cadence as CanonCadence])) return jsonResponse({ ok: false, error: 'cleaning_quote_mismatch' }, 400);
    b.cleaning_selected_range = selected === 'quote' ? 'Over 7,000 sq ft' : cleaningBand(selected)?.range;
  }
  // The preferred day must be one a Pro covers for every chosen service in this ZIP (service_days, via booking_days).
  if (!noDayChosen(b.preferred_day)) {
    const { data: offered, error: daysErr } = await admin.rpc('booking_days', { _zip: b.zip, _services: services });
    if (daysErr) { console.error('[reservation-submit] booking_days', daysErr.message); return jsonResponse({ ok: false, error: 'day_check_failed' }, 500); }
    if (!dayOffered(b.preferred_day, offered as number[] | null)) return jsonResponse({ ok: false, error: 'day_not_offered', offered: offered ?? [] }, 409);
    // Alternate days are requests too: keep only days a Pro covers here; never fail the booking over them.
    b.alternate_days = b.alternate_days.filter((d) => d !== b.preferred_day && dayOffered(d, offered as number[] | null));
  } else {
    b.alternate_days = [];
  }
  const customQuote = lines.some((l) => l.size === 'quote');
  const monthlyCents = Math.round(lines.filter((l) => l.size !== 'quote').reduce((n, l) => n + l.monthly, 0) * 100);
  const email = b.email.toLowerCase();

  // No reservation without a stored "what's included" acceptance per service.
  // Duplicate detection: same email OR same street+ZIP updates the existing reservation.
  const [limited, car, scope, { data: dupes }] = await Promise.all([
    limiting,
    services.includes('detailing') ? admin.from('app_settings').select('value').eq('key', 'car_booking_enabled').maybeSingle() : null,
    verifyScopeAcceptance(admin, { ref: b.scope_acceptance_ref, email, groups: groupsFor(services) }),
    admin.from('reservations').select('id, founding, update_count, street, zip, email, lawn_selected_size, services, user_id')
      .eq('is_test_row', !!b.is_test).neq('status', 'canceled').or(`email.eq.${email},and(zip.eq.${b.zip},street.ilike.${b.street.replace(/[,()%*]/g, ' ').trim()})`).order('created_at').limit(1),
  ]);
  if (limited) return limited;
  if (car && car.data?.value !== true) return jsonResponse({ ok: false, error: 'car_care_not_open' }, 400);
  // Owner rule (Jan 1 2027): each service's booking switch in service_availability. Tests always pass (audits).
  if (!b.is_test) {
    const availability = await loadAvailability();
    const notOpen = services.filter((svc) => { const k = availKey(svc); return k && availability[k].booking !== 'open'; });
    if (notOpen.length) return jsonResponse({ ok: false, error: 'service_not_open', services: notOpen, booking: notOpen.map((svc) => availability[availKey(svc)!].booking) }, 409);
  }
  if (!scope.ok) return jsonResponse({ ok: false, error: 'scope_acceptance_required', missing: scope.missing }, 409);
  if (services.includes('detailing') && typeof b.spigot_at_parking !== 'boolean') return jsonResponse({ ok: false, error: 'spigot_answer_required' }, 400);

  const existing = dupes?.[0];

  // Partner credit and attribution are derived from the link, never trusted from the browser.
  const partner = partnerFor(b.src);
  const heardFrom = b.heard_from ?? heardFromSrc(b.src) ?? (b.referred_by_code ? 'referral' : 'not_answered');
  // Appreciation is stored only while the owner's switch is live (test accounts always).
  const apprCategory = b.appreciation_category && await appreciationLive(admin, email) ? b.appreciation_category : null;
  const record = {
    first_name: b.first_name, last_name: b.last_name, email, phone: b.phone, sms_consent: b.sms_consent,
    services, waitlist_services: [] as string[], quote: b.quote, lines, monthly_cents: monthlyCents,
    street: b.street, city: b.city, zip: b.zip, preferred_day: b.preferred_day, preferred_time: b.preferred_time,
    appreciation_category: apprCategory,
    alternate_days: b.alternate_days, schedule_flexibility: b.schedule_flexibility ?? (noDayChosen(b.preferred_day) ? 'any' : b.alternate_days.length ? 'flexible' : 'exact'),
    absence_preference: b.absence_preference ?? 'ask',
    heard_from: heardFrom, heard_other: heardFrom === 'other' ? (b.heard_other || null) : partner ? partner.name : null,
    partner_key: partner?.key ?? null, partner_name: partner?.name ?? null, partner_credit_cents: partner?.creditCents ?? null,
    ...(b.referred_by_code ? { referred_by_code: b.referred_by_code.toUpperCase() } : {}),
    lang: b.lang, is_test_row: !!b.is_test, src: b.src ?? null, session_id: b.session_id ?? null,
    gift_addons: b.gift_addons, custom_quote: customQuote,
    ...(b.size_estimate ? { size_estimate: b.size_estimate, size_estimate_source: String(b.size_estimate.source ?? 'miami_dade_property_appraiser').slice(0, 60) } : {}),
    scope_acceptance_ref: b.scope_acceptance_ref ?? null, spigot_at_parking: services.includes('detailing') ? b.spigot_at_parking ?? null : null,
    ...(b.cleaning_selected_size ? { cleaning_selected_size: b.cleaning_selected_size, cleaning_selected_range: b.cleaning_selected_range, cleaning_bathrooms: b.cleaning_bathrooms ?? null } : {}),
  };
  // Lawn size is the customer's best guess; Tidy verifies it from aerial imagery
  // before conversion. Larger than 12,000 sq ft arrives as size 'quote' → custom.
  const lawnLine = lines.find((l) => l.service === 'lawn');
  const lawnSelected = lawnLine ? (['1', '2', '3'].includes(String(lawnLine.size)) ? String(lawnLine.size) : 'custom') : null;
  // deno-lint-ignore no-explicit-any
  const lawnFields: Record<string, any> = { lawn_selected_size: lawnSelected };
  // A changed lawn answer or a new address needs a fresh measurement.
  if (!existing || existing.lawn_selected_size !== lawnSelected || existing.street !== b.street || existing.zip !== b.zip) {
    Object.assign(lawnFields, { lawn_measured_sqft: null, lawn_verified_size: null, lawn_verified_at: null, lawn_verified_by: null, lawn_size_variance: null, lawn_size_confirmation: null, lawn_confirm_token: null, lawn_old_monthly_cents: null, lawn_new_monthly_cents: null, lawn_confirmed_at: null });
  }
  Object.assign(record, lawnFields);
  // A signed-in customer booking with their own (verified) email is linked at once: no second account, no activation needed.
  const sessionUser = await signedInUser(req);
  if (sessionUser && sessionUser.email?.toLowerCase() === email && !existing?.user_id) Object.assign(record, { user_id: sessionUser.id });
  const q = existing
    ? admin.from('reservations').update({ ...record, update_count: (existing.update_count ?? 0) + 1, updated_at: new Date().toISOString() }).eq('id', existing.id)
    : admin.from('reservations').insert(record);
  const { data: row, error } = await q.select('*').single();
  if (error || !row) { console.error('[reservation-submit] write', error?.message); return jsonResponse({ ok: false, error: 'insert_failed' }, 500); }
  if (b.cleaning_walkthrough_slot_id && b.cleaning_selected_size === 'custom') {
    const { data: booked, error: bookingError } = await admin.rpc('reserve_cleaning_walkthrough', { _slot: b.cleaning_walkthrough_slot_id, _reservation: row.id });
    if (bookingError || !booked) return jsonResponse({ ok: false, error: 'walkthrough_time_unavailable', reservation_saved: true, id: row.id }, 409);
  }

  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  // Everything below the write runs after the response (kept alive by waitUntil): funnel events, emails, owner alert, text queueing.
  const after = (job: Promise<unknown>) => { if (rt?.waitUntil) rt.waitUntil(job); };
  const events: Record<string, unknown>[] = [];
  if (b.session_id && !b.is_test) events.push({ session_id: b.session_id, event: 'reserved', src: b.src ?? null, zip: b.zip, lang: b.lang, reservation_id: row.id });
  // Give $50 / Get $50: a new reservation that arrived on a member's link is one referral sign-up, with its src.
  if (!existing && !b.is_test && (row.referred_by_reservation_id || row.referred_by_user_id)) {
    events.push({ session_id: b.session_id ?? `res-${row.id}`, event: 'referral_signup', src: b.src ?? null, zip: b.zip, lang: b.lang, reservation_id: row.id, detail: { source: row.referred_by_reservation_id ? 'reservation' : 'member' } });
  }
  for (const ev of events) after(Promise.resolve(admin.from('founding_events').insert(ev)).then(() => {}, () => {}));

  // Account: linked already, an existing login for this email, or a new person who gets an activation link in the confirmation email.
  const accountUserId: string | null = row.user_id ?? null;
  const knownLogin = accountUserId ? null : await admin.rpc('auth_user_id_by_email', { _email: email }).then((x) => (typeof x.data === 'string' ? x.data : null), () => null);
  let accountUrl: string | null = null;
  if (!accountUserId) {
    const token = newActivationToken();
    const { error: tokErr } = await admin.from('account_activations').insert({ reservation_id: row.id, email, token_hash: await hashToken(token), lang: row.lang === 'es' ? 'es' : 'en', is_test: !!row.is_test_row,
      expires_at: new Date(Date.now() + ACTIVATION_TTL_DAYS * 864e5).toISOString(), sent_at: null, send_result: 'in_confirmation_email' });
    if (!tokErr) accountUrl = activationUrl(token, row.lang === 'es' ? 'es' : 'en');
  }
  // Measurement: bookings and services added to an existing booking (real customers; test rows are flagged).
  const before: string[] = (existing?.services as string[] | undefined) ?? [];
  const added = existing ? services.filter((x) => !before.includes(x)) : [];
  const acctEvents = [
    ...(!existing ? [{ event: 'booking_created', reservation_id: row.id, user_id: accountUserId, is_test: !!row.is_test_row, meta: { services, monthly_cents: row.monthly_cents, src: b.src ?? null } }] : []),
    ...added.map((svc) => ({ event: 'service_added', service: svc, reservation_id: row.id, user_id: accountUserId, is_test: !!row.is_test_row, meta: { via: b.src ?? 'founding', before, monthly_cents: row.monthly_cents } })),
    ...(existing ? before.filter((x) => !services.includes(x)).map((svc) => ({ event: 'service_removed', service: svc, reservation_id: row.id, user_id: accountUserId, is_test: !!row.is_test_row, meta: { via: b.src ?? 'founding' } })) : []),
  ];
  if (acctEvents.length) after(Promise.resolve(admin.from('account_events').insert(acctEvents)).then(() => {}, () => {}));

  // Notifications run after the response; they can never fail the reservation.
  after(notify(row, !!existing, b.page, liveTest, accountUrl).catch((e) => console.error('[reservation-submit] notify crashed', e)));

  // Server copy of the browser's Lead event (same event id, so Meta counts it once). New, non-test reservations only.
  if (!existing && !b.is_test) {
    const lead = fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/track-conversion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` },
      body: JSON.stringify({
        event: 'lead', event_id: `res-${row.id}`, email: b.email, phone: b.phone,
        value: Math.round(b.lines.reduce((n, l) => n + l.monthly, 0)), currency: 'USD',
        fbp: b.meta?.fbp, fbc: b.meta?.fbc, source_url: /^https?:\/\//.test(b.meta?.url ?? '') ? b.meta!.url : undefined,
        ip: (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || undefined, user_agent: req.headers.get('user-agent') ?? undefined,
      }),
    }).then((r) => r.text()).catch((e) => console.error('[reservation-submit] lead relay', e));
    if (rt?.waitUntil) rt.waitUntil(lead);
    // Completed-booking copy (Meta Schedule / GA4 booking_complete), deduplicated with the browser by id book-<id>.
    const booking = fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/track-conversion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` },
      body: JSON.stringify({
        event: 'booking', event_id: `book-${row.id}`, email: b.email, phone: b.phone,
        value: Math.round(b.lines.reduce((n, l) => n + l.monthly, 0)), currency: 'USD',
        fbp: b.meta?.fbp, fbc: b.meta?.fbc, source_url: /^https?:\/\//.test(b.meta?.url ?? '') ? b.meta!.url : undefined,
        ip: (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || undefined, user_agent: req.headers.get('user-agent') ?? undefined,
      }),
    }).then((r) => r.text()).catch((e) => console.error('[reservation-submit] booking relay', e));
    if (rt?.waitUntil) rt.waitUntil(booking);
  }

  const { data: grant } = await admin.from('founding_grants').select('founding_number').eq('reservation_id', row.id).is('cancelled_at', null).maybeSingle();
  return jsonResponse({ ok: true, id: row.id, updated: !!existing, founding: row.founding, founding_number: grant?.founding_number ?? null, referral_code: row.referral_code ?? null, waitlist: row.waitlist_services ?? [], account: accountUserId ? 'linked' : knownLogin ? 'existing' : 'new', added_services: added });
});
