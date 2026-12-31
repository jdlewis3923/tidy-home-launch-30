import '../_shared/http.ts';
// Tidy Sales desk (owner ask, Dec 24 2026). One scheduled function, three modes:
//  tick    (hourly): catch up analysis, mark bookings, personalized 24h/72h follow-ups, booking-error recovery.
//  nightly (8:30 PM ET): score finished conversations for the 9 PM report.
//  first_touch: first text to a Meta form lead. lsa_reply: answer for a Google LSA message (x-intake-secret).
//  weekly  (Mon 7 AM ET): booked-vs-not learning -> recommendations for owner approval (never auto-applied).
// Sends only through send-twilio-sms (window, STOP, idempotency, signature). Follow-up and recovery
// sends stay previews until app_settings.sales_desk.followups_send / recovery_send are switched on.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { withCronCompletion } from '../_shared/cron-completion.ts';
import { isCronAuthorized } from '../_shared/cron-auth.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { vendorFetch } from '../_shared/http.ts';
import { analyzeConversation, buildFollowup, scoreConversation, weeklyLearning } from '../_shared/sales-desk.ts';
import { followupDue, isHoliday, isOptOutText, isProspectPhone, prospectPhoneSet, recoveryText, type SalesRow } from '../_shared/sales-rules.ts';
import { lintReply } from '../_shared/reply-lint.ts';
import { PRICE_CANON } from '../_shared/support-assistant.ts';
import { quote as engineQuote } from '../_shared/quote-engine.ts';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { firstTouch, lsaReply } from './first-reply.ts';

const URL_ = Deno.env.get('SUPABASE_URL') ?? '';
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const AI = Deno.env.get('LOVABLE_API_KEY') ?? '';
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } });
const digits = (p: string | null | undefined) => (p ?? '').replace(/\D/g, '').slice(-10);
// deno-lint-ignore no-explicit-any
type DB = any;

/** Last-10-digit phones of Pro prospects; their texts get no customer alerts or follow-ups. */
async function prospectPhones(db: DB): Promise<Set<string>> {
  const { data } = await db.from('leads').select('phone').eq('details->>pro_prospect', 'true').not('phone', 'is', null).limit(1000);
  return prospectPhoneSet(data);
}

async function settings(db: DB) {
  const { data } = await db.from('app_settings').select('value').eq('key', 'sales_desk').maybeSingle();
  const v = (data?.value ?? {}) as Record<string, unknown>;
  return { followupsSend: v.followups_send === true, recoverySend: v.recovery_send === true };
}

async function sendSms(to: string, body: string, key: string, template: string) {
  const r = await vendorFetch(`${URL_}/functions/v1/send-twilio-sms`, {
    method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ to_phone_e164: to, body, idempotency_key: key, template_name: template, triggered_by: 'sales-desk' }),
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 202 && d?.queued === true) return { status: 'queued' as const, sid: null };
  if (r.ok && (d?.sent === true || d?.reason === 'duplicate_idempotency_key')) return { status: 'sent' as const, sid: d?.message_sid ?? null };
  if (r.ok && d?.skipped) return { status: 'skipped' as const, sid: null, reason: String(d.skipped) };
  return { status: 'failed' as const, sid: null, reason: `${r.status} ${String(d?.error ?? '').slice(0, 120)}` };
}

/** Mark conversations booked when a reservation with the same phone appears after the conversation started. */
async function markBookings(db: DB) {
  const { data: rows } = await db.from('sales_conversations').select('conversation_id, phone, created_at').eq('booked', false).not('phone', 'is', null).gte('created_at', new Date(Date.now() - 30 * 86400000).toISOString()).limit(300);
  let n = 0;
  for (const r of rows ?? []) {
    const d = digits(r.phone);
    if (d.length !== 10) continue;
    const { data: res } = await db.from('reservations').select('id, phone, created_at').gte('created_at', r.created_at).eq('is_test_row', false).ilike('phone', `%${d.slice(-7)}`).limit(5);
    const hit = (res ?? []).find((x: { phone: string }) => digits(x.phone) === d);
    if (hit) {
      await db.from('sales_conversations').update({ booked: true, booked_reservation_id: hit.id, booked_at: hit.created_at, stage: 'booked', updated_at: new Date().toISOString() }).eq('conversation_id', r.conversation_id);
      await db.from('sales_followups').update({ led_to_booking: true }).eq('conversation_id', r.conversation_id).eq('status', 'sent').lte('sent_at', hit.created_at);
      n++;
    }
  }
  return n;
}

/** Analyze conversations whose newest message is newer than their last analysis (backstop for the live hook). */
async function catchUpAnalysis(db: DB) {
  const since = new Date(Date.now() - 3 * 86400000).toISOString();
  const { data: convs } = await db.from('support_conversations').select('id, last_message_at, customer_name').gte('last_message_at', since).is('pro_user_id', null).limit(100);
  const { data: done } = await db.from('sales_conversations').select('conversation_id, analyzed_at').in('conversation_id', (convs ?? []).map((c: { id: string }) => c.id));
  const at = new Map((done ?? []).map((d: { conversation_id: string; analyzed_at: string }) => [d.conversation_id, d.analyzed_at]));
  let n = 0;
  for (const c of convs ?? []) {
    const a = at.get(c.id);
    if (a && Date.parse(a as string) >= Date.parse(c.last_message_at)) continue;
    await analyzeConversation(db, AI, c.id); n++;
    if (n >= 25) break;
  }
  return n;
}

async function followups(db: DB, send: boolean, only?: string, force = false) {
  const out: Record<string, unknown>[] = [];
  let q = db.from('sales_conversations').select('*').eq('booked', false).eq('channel', 'sms').lt('followups_sent', 2).gte('last_customer_at', new Date(Date.now() - 10 * 86400000).toISOString());
  if (only) q = db.from('sales_conversations').select('*').eq('conversation_id', only);
  const { data: rows } = await q.limit(50);
  const prospects = await prospectPhones(db);
  for (const row of (rows ?? []) as (SalesRow & { conversation_id: string })[]) {
    if (isProspectPhone(row.phone, prospects)) { if (only) out.push({ conversation_id: row.conversation_id, skip: 'pro_prospect' }); continue; }
    const [{ data: conv }, { data: contact }, { data: recent }] = await Promise.all([
      db.from('support_conversations').select('status').eq('id', row.conversation_id).maybeSingle(),
      db.from('contacts').select('sms_stopped').eq('phone', row.phone).limit(5),
      db.from('sms_outbox').select('id, triggered_by').eq('to_phone_e164', row.phone).gte('created_at', new Date(Date.now() - 86400000).toISOString()).neq('triggered_by', 'sales-desk').limit(1),
    ]);
    const due = followupDue(row, new Date(), {
      smsStopped: (contact ?? []).some((c: { sms_stopped: boolean }) => c.sms_stopped),
      recentOtherText: (recent ?? []).length > 0,
      escalated: conv?.status === 'escalated',
      holiday: isHoliday(new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })),
    });
    if ('skip' in due && force && only) {
      // Preview only (owner review): show what the next follow-up would say, ignoring timing. Never sends or stores.
      const kind = row.followups_sent === 0 ? '24h' : '72h';
      const built = await buildFollowup(db, AI, row, kind, PRICE_CANON);
      const review = built ? { objection: built.review.objection, issues: built.review.issues, blocked: built.review.blocked } : null;
      // Stored as preview_forced (never sent); the real follow-up later overwrites it.
      await db.from('sales_followups').upsert({ conversation_id: row.conversation_id, kind, body: built?.body ?? '', review, status: 'preview_forced', detail: { would_skip_now: due.skip } }, { onConflict: 'conversation_id,kind' });
      out.push({ conversation_id: row.conversation_id, kind, would_skip_now: due.skip, body: built?.body ?? null, review });
      continue;
    }
    if ('skip' in due) { if (only) out.push({ conversation_id: row.conversation_id, skip: due.skip }); continue; }
    const { data: existing } = await db.from('sales_followups').select('id, status, body').eq('conversation_id', row.conversation_id).eq('kind', due.kind).maybeSingle();
    if (existing && !['preview', 'preview_forced', 'approved'].includes(existing.status)) continue;
    // Owner-approved wording is sent exactly as approved (still linted); otherwise the writer drafts it.
    const built = existing?.status === 'approved' && existing.body && lintReply(existing.body, 'sms').length === 0
      ? { body: existing.body as string, review: { reply: existing.body as string, passed: true, revised: false, blocked: false, objection: 'owner_approved' as never, issues: [] as string[] } }
      : await buildFollowup(db, AI, row, due.kind, PRICE_CANON);
    if (!built || built.review.blocked) {
      await db.from('sales_followups').upsert({ conversation_id: row.conversation_id, kind: due.kind, body: built?.body ?? '', review: built?.review ?? null, status: 'skipped', detail: { reason: built ? 'review_blocked' : 'no_draft' } }, { onConflict: 'conversation_id,kind' });
      continue;
    }
    let status = 'preview'; let detail: Record<string, unknown> = {};
    if (send && !row.is_test) {
      const r = await sendSms(row.phone!, built.body, `sales-fu:${row.conversation_id}:${due.kind}`, `sales_followup_${due.kind}`);
      status = r.status; detail = { sid: r.sid, reason: (r as { reason?: string }).reason ?? null };
      if (r.status === 'sent' || r.status === 'queued') {
        await db.from('support_messages').insert({ conversation_id: row.conversation_id, direction: 'outbound', sender_type: 'ai', body: r.status === 'queued' ? `[queued for next send window] ${built.body}` : built.body, twilio_sid: r.sid });
        await db.from('sales_conversations').update({ followups_sent: row.followups_sent + 1, last_tidy_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('conversation_id', row.conversation_id);
      }
    }
    await db.from('sales_followups').upsert({ conversation_id: row.conversation_id, kind: due.kind, body: built.body, review: { objection: built.review.objection, issues: built.review.issues, revised: built.review.revised }, status, detail, sent_at: status === 'sent' ? new Date().toISOString() : null }, { onConflict: 'conversation_id,kind' });
    out.push({ conversation_id: row.conversation_id, kind: due.kind, status, body: built.body });
  }
  return out;
}

/** Booking errors: open recovery tasks -> owner task + (when switched on) a text restating their saved selections. */
async function recoveries(db: DB, send: boolean, onlyId?: string) {
  let q = db.from('sales_recoveries').select('*').in('status', ['open', 'preview']).lte('created_at', new Date(Date.now() - 3 * 60000).toISOString()).gte('created_at', new Date(Date.now() - 3 * 86400000).toISOString());
  if (onlyId) q = db.from('sales_recoveries').select('*').eq('id', onlyId).in('status', ['open', 'preview']);
  const { data: rows } = await q.limit(20);
  const out: Record<string, unknown>[] = [];
  for (const r of rows ?? []) {
    // Recovered on their own? (the booking went through later in the same session, or a reservation with that phone exists)
    const { data: ok } = await db.from('founding_events').select('id').eq('session_id', r.session_id).in('event', ['booking_persisted', 'reserve_success']).limit(1);
    const d = digits(r.phone);
    const { data: res } = d.length === 10 ? await db.from('reservations').select('id, phone').gte('created_at', r.created_at).ilike('phone', `%${d.slice(-7)}`).limit(5) : { data: [] };
    if ((ok ?? []).length || (res ?? []).some((x: { phone: string }) => digits(x.phone) === d)) {
      await db.from('sales_recoveries').update({ status: 'recovered', updated_at: new Date().toISOString() }).eq('id', r.id); continue;
    }
    const body = recoveryText(r);
    if (r.status === 'open') {
      await db.from('admin_alerts').insert({
        alert_type: 'sales_booking_recovery', tier: 'digest', title: 'Booking error — recovery text ready',
        body: `${r.first_name ?? 'Customer'} (${r.zip ?? '?'}) tried to book ${(r.selections?.services ?? []).join(' + ') || 'a plan'}${r.selections?.price_cents ? ` at $${Math.round(r.selections.price_cents / 100)}/month` : ''}. Error: ${r.failure || 'unknown'}.`,
        context: { recovery_id: r.id, session_id: r.session_id, is_test: r.is_test },
      }).then(() => {}, () => {});
    }
    const canText = !!body && !!r.phone && r.selections?.sms_consent === true && lintReply(body, 'sms').length === 0;
    if (send && canText && !r.is_test) {
      const e164 = r.phone.startsWith('+') ? r.phone : `+1${d}`;
      const s = await sendSms(e164, body!, `sales-recover:${r.id}`, 'sales_booking_recovery');
      if (s.status === 'sent' || s.status === 'queued') {
        // Start a text conversation so YES lands with the assistant, which sees the saved selections in context.
        const { data: conv } = await db.from('support_conversations').insert({ channel: 'sms', customer_phone_e164: e164, customer_name: r.first_name, status: 'open', last_message_at: new Date().toISOString() }).select('id').single();
        if (conv?.id) await db.from('support_messages').insert({ conversation_id: conv.id, direction: 'outbound', sender_type: 'ai', body: body!, twilio_sid: s.sid });
        // Never stack the founding recovery sequence on top.
        if (r.lead_id) await db.from('sms_outbox').update({ status: 'canceled', last_error: 'sales_desk_recovery_sent', updated_at: new Date().toISOString() }).like('idempotency_key', `recover-%:${r.lead_id}`).eq('status', 'queued');
        await db.from('sales_recoveries').update({ status: 'texted', body, sms_key: `sales-recover:${r.id}`, updated_at: new Date().toISOString() }).eq('id', r.id);
        out.push({ id: r.id, status: 'texted' }); continue;
      }
    }
    await db.from('sales_recoveries').update({ status: 'preview', body: canText ? body : null, updated_at: new Date().toISOString() }).eq('id', r.id);
    out.push({ id: r.id, status: 'preview', can_text: canText });
  }
  return out;
}

/** Owner alerts that cannot wait: a customer asked for a call, or a customer question has gone unanswered. */
async function escalations(db: DB) {
  const { data: rows } = await db.from('sales_conversations').select('conversation_id, phone, customer_name, callback_requested, unanswered_question, last_customer_at, last_tidy_at, alerted_at, is_test, stage').eq('is_test', false).gte('last_customer_at', new Date(Date.now() - 86400000).toISOString()).limit(100);
  // A STOP / opt-out is not a question waiting for an answer: Twilio confirms it and Tidy must never text back.
  const phones = (rows ?? []).map((r: { phone: string | null }) => r.phone).filter(Boolean) as string[];
  const { data: stopped } = phones.length ? await db.from('contacts').select('phone').in('phone', phones).eq('sms_stopped', true) : { data: [] };
  const stoppedSet = new Set((stopped ?? []).map((c: { phone: string }) => c.phone));
  const prospects = await prospectPhones(db);
  let n = 0;
  for (const r of rows ?? []) {
    if (isProspectPhone(r.phone, prospects)) continue;
    if (r.alerted_at && Date.parse(r.alerted_at) >= Date.parse(r.last_customer_at)) continue;
    if (['opted_out', 'declined'].includes(String(r.stage ?? '')) || stoppedSet.has(r.phone)) continue;
    const { data: lastIn } = await db.from('support_messages').select('body').eq('conversation_id', r.conversation_id).eq('direction', 'inbound').order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (isOptOutText(lastIn?.body)) {
      await db.from('sales_conversations').update({ stage: 'opted_out', alerted_at: new Date().toISOString() }).eq('conversation_id', r.conversation_id);
      continue;
    }
    const waitingMin = r.last_tidy_at && Date.parse(r.last_tidy_at) >= Date.parse(r.last_customer_at) ? 0 : (Date.now() - Date.parse(r.last_customer_at)) / 60000;
    const why = r.callback_requested ? 'asked to speak with someone' : waitingMin >= 15 ? `has waited ${Math.round(waitingMin)} min with no answer` : r.unanswered_question ? `question not answered: "${r.unanswered_question}"` : null;
    if (!why) continue;
    await db.from('admin_alerts').insert({
      alert_type: 'sales_customer_waiting', tier: 'urgent', title: `Customer ${why}`,
      body: `${r.customer_name ?? 'Customer'} …${(r.phone ?? '').slice(-4)} ${why}.${r.unanswered_question ? ` Their question: ${r.unanswered_question}` : ''}`,
      context: { conversation_id: r.conversation_id, is_test: false },
    }).then(() => {}, () => {});
    await db.from('sales_conversations').update({ alerted_at: new Date().toISOString() }).eq('conversation_id', r.conversation_id);
    n++;
  }
  return n;
}

async function nightly(db: DB) {
  const cutoff = new Date(Date.now() - 2 * 3600000).toISOString();
  const { data: rows } = await db.from('sales_conversations').select('conversation_id, last_customer_at, last_tidy_at, quality_scored_at, stage').gte('updated_at', new Date(Date.now() - 2 * 86400000).toISOString()).limit(60);
  let n = 0;
  for (const r of rows ?? []) {
    const last = Math.max(Date.parse(r.last_customer_at ?? 0), Date.parse(r.last_tidy_at ?? 0));
    if (!last || last > Date.parse(cutoff)) continue; // still active
    if (r.quality_scored_at && Date.parse(r.quality_scored_at) >= last) continue;
    await scoreConversation(db, AI, r.conversation_id, PRICE_CANON); n++;
  }
  return n;
}

const LsaSchema = z.object({
  thread_id: z.string().trim().min(1).max(200), from_address: z.string().trim().min(1).max(320), subject: z.string().max(500).default(''),
  body_text: z.string().min(1).max(50_000), received_at: z.string().optional(), test: z.boolean().optional(),
});

async function sameSecret(a: string, b: string): Promise<boolean> {
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let diff = 0; for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

/** Google LSA messages, called by Zapier with x-intake-secret (never the service key). */
async function handleLsa(req: Request, body: unknown) {
  const db = createClient(URL_, KEY, { auth: { persistSession: false } });
  const { data } = await db.from('app_settings').select('value').eq('key', 'lsa_intake_secret').maybeSingle();
  const secret = typeof data?.value === 'string' ? data.value : '';
  if (secret.length < 32 || !(await sameSecret(req.headers.get('x-intake-secret') ?? '', secret))) return json({ send: false, reply_text: '', reason: 'unauthorized' }, 401);
  const parsed = LsaSchema.safeParse(body);
  if (!parsed.success) return json({ send: false, reply_text: '', reason: 'validation_failed', fields: parsed.error.flatten().fieldErrors }, 400);
  const at = Date.parse(parsed.data.received_at ?? '');
  try {
    return json(await lsaReply(db, AI, { ...parsed.data, received_at: new Date(Number.isFinite(at) ? at : Date.now()).toISOString() }, parsed.data.test === true));
  } catch (e) {
    console.error('[sales-desk] lsa_reply', e instanceof Error ? e.message : e);
    return json({ send: false, reply_text: '', reason: 'error' }, 500);
  }
}

Deno.serve(withCronCompletion(async (req) => {
  const body = await req.json().catch(() => ({}));
  if (body?.mode === 'lsa_reply') return handleLsa(req, body);
  if (!(await isCronAuthorized(req))) {
    const auth = await requireServiceOrAdmin(req);
    if (!auth.ok) return json({ ok: false, error: auth.error }, auth.status);
  }
  const db = createClient(URL_, KEY, { auth: { persistSession: false } });
  const mode = String(body.mode ?? 'tick');
  const cfg = await settings(db);
  const dry = body.dry_run === true;
  try {
    if (mode === 'first_touch') {
      const id = z.string().uuid().safeParse(body.lead_id);
      if (!id.success) return json({ ok: false, error: 'lead_id must be a uuid' }, 400);
      if (dry) return json(await firstTouch(db, AI, sendSms, id.data, true));
      // The database call gives up after 30 s; the draft can take longer, so finish it off the response path.
      const work = firstTouch(db, AI, sendSms, id.data, false).catch(async (e) => {
        const why = e instanceof Error ? e.message : 'unknown';
        console.error('[sales-desk] first_touch', why);
        await db.from('admin_alerts').upsert({ alert_type: 'meta_first_touch', level: 'action', category: 'acquisition', tier: 'digest', title: 'Meta lead first text hit an error', body: `Check the lead and conversation before texting. ${why}`, context: { lead_id: id.data }, action_url: '/admin/leads', dedupe_key: `meta-first-touch:${id.data}` }, { onConflict: 'dedupe_key', ignoreDuplicates: true });
      });
      (globalThis as unknown as { EdgeRuntime: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime.waitUntil(work);
      return json({ ok: true, accepted: true }, 202);
    }
    if (mode === 'tick') {
      const analyzed = await catchUpAnalysis(db);
      const booked = await markBookings(db);
      const fu = await followups(db, cfg.followupsSend && !dry);
      const rec = await recoveries(db, cfg.recoverySend && !dry);
      const alerts = dry ? 0 : await escalations(db);
      return json({ ok: true, analyzed, booked, followups: fu.length, recoveries: rec.length, alerts });
    }
    if (mode === 'recover') {
      // Give the page's own retry ~90 s to succeed, then work this booking error right away.
      await new Promise((r) => setTimeout(r, 90_000));
      return json({ ok: true, out: await recoveries(db, cfg.recoverySend && !dry, String(body.id)) });
    }
    if (mode === 'analyze') return json({ ok: true, row: await analyzeConversation(db, AI, String(body.conversation_id)) });
    if (mode === 'preview_followup') return json({ ok: true, out: await followups(db, false, String(body.conversation_id), body.force === true) });
    if (mode === 'nightly') return json({ ok: true, scored: await nightly(db) });
    // Verified quote for any channel (LSA, Facebook, MAP, owner-sent quotes): facts in, engine price out.
    if (mode === 'quote') return json({ ok: true, quote: engineQuote(body.facts ?? {}) });
    if (mode === 'score') return json({ ok: true, quality: await scoreConversation(db, AI, String(body.conversation_id), PRICE_CANON) });
    if (mode === 'weekly') {
      const d = new Date(); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      return json({ ok: true, ...(await weeklyLearning(db, AI, d.toISOString().slice(0, 10))) });
    }
    return json({ ok: false, error: 'unknown mode' }, 400);
  } catch (e) {
    console.error('[sales-desk]', e instanceof Error ? e.message : e);
    return json({ ok: false, error: 'sales desk failed' }, 500);
  }
}));
