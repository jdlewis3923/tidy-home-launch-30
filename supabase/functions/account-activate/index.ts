import '../_shared/http.ts'; // bounds every outbound call in this invocation (timeouts)
// Booking → account activation (owner brief Jan 1 2027). Public; the emailed single-purpose token is the proof
// of email ownership. Actions:
//   send     {reservation_id, session_id}  — from the booking confirmation screen (same browser session only)
//   request  {email}                       — from /login "Activate my account"; always answers the same way
//   check    {t}                           — what the /activate page shows (masked email, plan, state)
//   activate {t, password?}                — new person: creates the user (email confirmed), links the booking;
//                                            existing person: links the booking and returns a one-time sign-in
//   resend   {t}                           — expired/used link: a fresh link to the same booking's email
// A booking never depends on activation; activation only sets reservations.user_id and fills an empty profile.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { enforceRateLimit } from '../_shared/rate-limit.ts';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { activationEmail, activationUrl, hashToken, isActivationToken, maskEmail, newActivationToken, planLabel, ACTIVATION_TTL_DAYS } from '../_shared/account-activation.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('send'), reservation_id: z.string().uuid(), session_id: z.string().min(6).max(120) }),
  z.object({ action: z.literal('request'), email: z.string().email().max(200), lang: z.enum(['en', 'es']).optional() }),
  z.object({ action: z.literal('check'), t: z.string() }),
  z.object({ action: z.literal('activate'), t: z.string(), password: z.string().min(8).max(200).optional() }),
  z.object({ action: z.literal('resend'), t: z.string() }),
]);

type Res = { id: string; email: string; first_name: string | null; last_name: string | null; phone: string | null; street: string | null; city: string | null; zip: string | null;
  services: string[] | null; lang: string | null; status: string; is_test_row: boolean; user_id: string | null; preferred_day: string | null; preferred_time: string | null; sms_consent: boolean | null };
const RES_COLS = 'id, email, first_name, last_name, phone, street, city, zip, services, lang, status, is_test_row, user_id, preferred_day, preferred_time, sms_consent';

async function findUserIdByEmail(email: string): Promise<string | null> {
  const { data } = await admin.rpc('auth_user_id_by_email', { _email: email });
  return typeof data === 'string' ? data : null;
}

async function logEvent(event: string, r: Res, userId: string | null, meta: Record<string, unknown> = {}) {
  await admin.from('account_events').insert({ event, reservation_id: r.id, user_id: userId, is_test: r.is_test_row, meta }).then(() => {}, () => {});
}

/** Issues a new token and emails it. Earlier unused links keep working until one is used (the booking is then linked). */
async function issueAndSend(r: Res, reason: string) {
  const lang = r.lang === 'es' ? 'es' : 'en';
  const token = newActivationToken();
  const now = new Date();
  const { data: row, error } = await admin.from('account_activations').insert({
    reservation_id: r.id, email: r.email, token_hash: await hashToken(token), lang, is_test: r.is_test_row,
    expires_at: new Date(now.getTime() + ACTIVATION_TTL_DAYS * 864e5).toISOString(),
  }).select('id').single();
  if (error || !row) return { ok: false as const, error: 'token_failed' };
  const existing = !!(r.user_id || await findUserIdByEmail(r.email));
  const em = activationEmail({ first: r.first_name, services: r.services ?? [], url: activationUrl(token, lang), lang, existingAccount: existing });
  const T = r.is_test_row ? '[TEST] ' : '';
  const sent = await sendBrevoEmail({ to: { email: r.email, name: r.first_name ?? undefined }, marketing: false, messagePurpose: 'customer_transactional',
    subject: T + em.subject, htmlContent: em.html, label: 'account-activation', tags: ['account-activation'], idempotencyKey: `account-activation:${row.id}`,
    // Test bookings (owner's devices / [TEST] identity) still get the real email so the journey can be proven end to end.
    ...(r.is_test_row ? { adminChannel: 'test' as const } : {}) })
    .catch((e) => ({ sent: false, reason: (e instanceof Error ? e.message : 'network_error') as string }));
  const result = sent.sent ? 'sent' : String((sent as { reason?: string }).reason ?? 'failed');
  await admin.from('account_activations').update({ sent_at: sent.sent ? new Date().toISOString() : null, send_result: result }).eq('id', row.id);
  await logEvent(sent.sent ? 'invitation_sent' : 'invitation_failed', r, r.user_id, { reason, result });
  if (!sent.sent) {
    await admin.from('integration_logs').insert({ source: 'internal', event: 'account_activate.send_failed', status: 'error', error_message: result, detail: { reservation_id: r.id } }).then(() => {}, () => {});
    return { ok: false as const, error: 'email_failed', email_masked: maskEmail(r.email) };
  }
  return { ok: true as const, email_masked: maskEmail(r.email), existing_account: existing };
}

async function byToken(t: string) {
  if (!isActivationToken(t)) return null;
  const { data: a } = await admin.from('account_activations').select('id, reservation_id, email, expires_at, used_at, superseded_at, user_id').eq('token_hash', await hashToken(t)).maybeSingle();
  if (!a) return null;
  const { data: r } = await admin.from('reservations').select(RES_COLS).eq('id', a.reservation_id).maybeSingle();
  return r ? { a, r: r as Res } : null;
}

function state(a: { expires_at: string; used_at: string | null; superseded_at: string | null }, r: Res) {
  if (r.status === 'canceled') return 'canceled';
  if (a.used_at || r.user_id) return 'used';
  if (a.superseded_at) return 'superseded';
  if (new Date(a.expires_at).getTime() < Date.now()) return 'expired';
  return 'ready';
}

/** Fills only empty profile fields from the booking — never overwrites what the customer saved. */
async function fillProfile(userId: string, r: Res) {
  const { data: p } = await admin.from('profiles').select('user_id, first_name, last_name, phone, address_line1, city, zip, language, preferred_day, preferred_time').eq('user_id', userId).maybeSingle();
  const want: Record<string, unknown> = { first_name: r.first_name, last_name: r.last_name, phone: r.phone, address_line1: r.street, city: r.city ?? 'Miami', zip: r.zip,
    language: r.lang === 'es' ? 'es' : 'en', preferred_day: r.preferred_day, preferred_time: r.preferred_time };
  if (!p) { await admin.from('profiles').insert({ user_id: userId, ...want, signup_source: 'booking_activation', sms_opt_in: !!r.sms_consent }); return; }
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(want)) if (v != null && v !== '' && ((p as Record<string, unknown>)[k] == null || (p as Record<string, unknown>)[k] === '')) patch[k] = v;
  if (Object.keys(patch).length) await admin.from('profiles').update(patch).eq('user_id', userId);
}

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
  const limited = await enforceRateLimit(req, { bucket: 'account-activate', limit: 40, windowSeconds: 3600 });
  if (limited) return limited;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ ok: false, error: 'validation_failed' }, 400);
  const b = parsed.data;

  if (b.action === 'send') {
    const { data: r } = await admin.from('reservations').select(RES_COLS + ', session_id').eq('id', b.reservation_id).maybeSingle();
    const row = r as (Res & { session_id: string | null }) | null;
    // Only the browser that made the booking can ask from the confirmation screen; the email still goes to the booking's own address.
    if (!row || !row.session_id || row.session_id !== b.session_id || row.status === 'canceled') return jsonResponse({ ok: false, error: 'not_found' }, 404);
    if (row.user_id) return jsonResponse({ ok: true, already_active: true, email_masked: maskEmail(row.email) });
    const { count } = await admin.from('account_activations').select('id', { count: 'exact', head: true }).eq('reservation_id', row.id).gte('created_at', new Date(Date.now() - 36e5).toISOString());
    if ((count ?? 0) >= 4) return jsonResponse({ ok: false, error: 'too_many', email_masked: maskEmail(row.email) }, 429);
    return jsonResponse(await issueAndSend(row, 'confirmation_screen'));
  }

  if (b.action === 'request') {
    const email = b.email.trim().toLowerCase();
    const { data: r } = await admin.from('reservations').select(RES_COLS).eq('email', email).not('status', 'in', '(canceled,converted)').order('updated_at', { ascending: false }).limit(1).maybeSingle();
    const row = r as Res | null;
    if (row && !row.user_id) {
      const { count } = await admin.from('account_activations').select('id', { count: 'exact', head: true }).eq('reservation_id', row.id).gte('created_at', new Date(Date.now() - 36e5).toISOString());
      if ((count ?? 0) < 4) await issueAndSend(row, 'login_request');
    }
    // Same answer whether or not a booking exists: no one learns who booked.
    return jsonResponse({ ok: true });
  }

  const found = await byToken(b.t);
  if (!found) return jsonResponse({ ok: false, error: 'invalid' }, 404);
  const { a, r } = found;
  const st = state(a, r);

  if (b.action === 'check') {
    const existing = !!(r.user_id || await findUserIdByEmail(r.email));
    return jsonResponse({ ok: true, state: st, email_masked: maskEmail(r.email), first_name: r.first_name, plan: planLabel(r.services ?? [], r.lang === 'es' ? 'es' : 'en'),
      services: r.services ?? [], existing_account: existing, lang: r.lang === 'es' ? 'es' : 'en' });
  }

  if (b.action === 'resend') {
    if (st === 'canceled') return jsonResponse({ ok: false, error: 'canceled' }, 410);
    if (r.user_id) return jsonResponse({ ok: true, already_active: true, email_masked: maskEmail(r.email) });
    const { count } = await admin.from('account_activations').select('id', { count: 'exact', head: true }).eq('reservation_id', r.id).gte('created_at', new Date(Date.now() - 36e5).toISOString());
    if ((count ?? 0) >= 4) return jsonResponse({ ok: false, error: 'too_many' }, 429);
    return jsonResponse(await issueAndSend(r, `resend_${st}`));
  }

  // activate
  if (st !== 'ready') return jsonResponse({ ok: false, error: st, email_masked: maskEmail(r.email) }, 410);
  // One email, one person: a linked booking, or an existing login with this email, is never duplicated.
  let userId = r.user_id ?? await findUserIdByEmail(r.email);
  let created = false;
  if (!userId) {
    if (!b.password) return jsonResponse({ ok: false, error: 'password_required' }, 400);
    const { data: u, error } = await admin.auth.admin.createUser({ email: r.email, password: b.password, email_confirm: true,
      user_metadata: { first_name: r.first_name, last_name: r.last_name, phone: r.phone, language: r.lang === 'es' ? 'es' : 'en', source: 'booking_activation' } });
    if (error || !u?.user) {
      // A race with another tab that just created it: fall through to linking.
      userId = await findUserIdByEmail(r.email);
      if (!userId) return jsonResponse({ ok: false, error: 'create_failed' }, 500);
    } else { userId = u.user.id; created = true; }
  }
  // Claim the token first (single use), then link.
  const { data: claimed } = await admin.from('account_activations').update({ used_at: new Date().toISOString(), user_id: userId }).eq('id', a.id).is('used_at', null).select('id').maybeSingle();
  if (!claimed) return jsonResponse({ ok: false, error: 'used' }, 410);
  await admin.from('reservations').update({ user_id: userId }).eq('id', r.id).is('user_id', null);
  await fillProfile(userId, r);
  await logEvent('account_activated', r, userId, { created });
  if (created) return jsonResponse({ ok: true, created: true, email: r.email });
  // Existing login: the emailed token proves the address, so sign them straight in (one-time token, verified in the browser).
  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: 'magiclink', email: r.email });
  const hashed = (link?.properties as { hashed_token?: string } | undefined)?.hashed_token;
  if (linkErr || !hashed) return jsonResponse({ ok: true, created: false, linked: true, sign_in: null });
  return jsonResponse({ ok: true, created: false, linked: true, sign_in: { token_hash: hashed, type: 'magiclink' } });
});
