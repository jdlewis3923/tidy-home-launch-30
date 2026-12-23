// Phone sign-ups. The owner enters a caller's plan (create, admin only); nothing is reserved, counted or
// numbered until the customer confirms through their private link (get/confirm, by token). Confirming
// hands the stored plan to reservation-submit, the same door every web reservation uses.
// tick (service only, hourly): one reminder 24 hours after sending, expiry after 7 days; also the size confirmations.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { enforceRateLimit } from '../_shared/rate-limit.ts';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { tidyEmailShell } from '../_shared/email-brand.ts';
import { queueSms, isWindowOpen, nextOpenWindow } from '../_shared/sms-window.ts';
import { toE164 } from '../_shared/member-followups.ts';
import { priceLine, totalLine } from '../_shared/price-display.ts';
import { toGsm } from '../_shared/gsm.ts';
import { runSizeConfirmations } from '../_shared/size-confirm-run.ts';
import { runFirstVisitSteps } from '../_shared/first-visit-run.ts';
import { dayOffered, noDayChosen } from '../_shared/booking-day.ts';
import { runFirstCharges } from '../_shared/first-charge-run.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!; const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(URL_, KEY, { auth: { persistSession: false } });
const SITE = 'https://jointidy.co';
const Token = z.string().regex(/^[a-f0-9]{48}$/);
const Line = z.object({ service: z.enum(['cleaning', 'lawn', 'detailing']), size: z.union([z.number(), z.string()]), cadence: z.string().nullable(), monthly: z.number().min(0).max(5000), visits_per_month: z.number().min(0).max(10) });
const Payload = z.object({
  first_name: z.string().trim().min(1).max(60), last_name: z.string().trim().max(60).default(''), email: z.union([z.literal(''), z.string().trim().email().max(200)]), phone: z.string().trim().min(7).max(30),
  services: z.array(z.enum(['cleaning', 'lawn', 'detailing'])).min(1).max(3), lines: z.array(Line).min(1).max(3),
  street: z.string().trim().min(3).max(200), zip: z.string().regex(/^(33156|33183|33186)$/), lang: z.enum(['en', 'es']).default('en'),
}).passthrough();
const esc = (s: string) => s.replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);
const NAME: Record<string, [string, string]> = { cleaning: ['House Cleaning', 'Limpieza del hogar'], lawn: ['Lawn Care', 'Cuidado de la grama'], detailing: ['Car Care', 'Cuidado del carro'] };
const link = (token: string, es: boolean) => `${SITE}/reserve/confirm/phone/${token}${es ? '?lang=es' : ''}`;

type Row = { id: string; token: string; first_name: string; email: string; phone: string; lang: string; payload: z.infer<typeof Payload>; monthly_cents: number; text_ok: boolean; is_test: boolean; status: string; expires_at: string };

export function confirmSms(first: string, total: number, url: string, es: boolean, reminder = false) {
  return toGsm(es
    ? `${first}, ${reminder ? 'un recordatorio: tu' : 'tu'} plan de Tidy (${totalLine(total, true)}) está listo para confirmar, sin tarjeta: ${url}\n— Tidy Customer Care\nResponde STOP para salir.`
    : `${first}, ${reminder ? 'a reminder: your' : 'your'} Tidy plan (${totalLine(total)}) is ready to confirm, no card: ${url}\n— Tidy Customer Care\nReply STOP to opt out.`, es ? 'es' : 'en');
}

async function send(row: Row, reminder: boolean, textNow = true): Promise<{ email: string; sms: string }> {
  if (row.is_test) return { email: 'test_not_sent', sms: 'test_not_sent' };
  const es = row.lang === 'es'; const url = link(row.token, es); const total = row.monthly_cents / 100;
  const lines = row.payload.lines.map(l => `<p style="margin:0 0 8px"><b>${esc(NAME[l.service][es ? 1 : 0])}</b><br>${l.size === 'quote' ? (es ? 'Cotización personalizada' : 'Custom quote') : esc(priceLine(l.monthly, l.service === 'detailing' ? null : l.cadence as 'monthly' | 'biweekly' | 'weekly', es))}</p>`).join('');
  const subject = es ? 'Confirma tu reserva de Tidy' : 'Confirm your Tidy reservation';
  const html = tidyEmailShell({ member: true,
    heading: subject, eyebrow: es ? 'Reserva por teléfono' : 'Phone reservation',
    bodyHtml: `<p>${es ? `Hola ${esc(row.first_name)}, gracias por llamar. Este es el plan que preparamos contigo:` : `Hi ${esc(row.first_name)}, thanks for calling. Here is the plan we set up with you:`}</p>${lines}<p><b>Total: ${esc(totalLine(total, es))}</b></p><p>${es ? 'Confírmalo con el enlace. Sin tarjeta. Tidy Customer Care confirma el día de tu primera visita y no se cobra nada hasta después de ella. Este enlace vence en 7 días.' : "Confirm it with the link. No card. Tidy Customer Care confirms your first visit day, and nothing is charged until after it. This link expires in 7 days."}</p>`,
    ctaUrl: url, ctaLabel: es ? 'Revisar y confirmar' : 'Review and confirm',
  });
  // A caller who gave no email adds it on the confirmation page; until then there is nothing to email.
  const sent = row.email ? await sendBrevoEmail({ to: { email: row.email, name: row.first_name }, marketing: false, subject, htmlContent: html, label: 'assisted-reservation', tags: ['reservation'], idempotencyKey: `assisted:${row.id}:${reminder ? 'reminder' : 'confirm'}` }) : { sent: false, alreadySent: false, reason: 'no_email' };
  let sms = 'not_requested';
  const phone = toE164(row.phone);
  if (row.text_ok && phone && textNow) {
    const now = new Date();
    const r = await queueSms(admin, { to_phone_e164: phone, body: confirmSms(row.first_name, total, url, es, reminder), idempotency_key: `assisted:${row.id}:${reminder ? 'reminder' : 'confirm'}`, template_name: 'assisted_reservation', triggered_by: 'assisted-reservation', expires_at: row.expires_at }, 'assisted_reservation', isWindowOpen(now) ? now : nextOpenWindow(now));
    sms = r.queued ? 'queued' : `error:${r.error ?? 'queue failed'}`;
  }
  return { email: sent.sent || sent.alreadySent ? 'sent' : `error:${sent.reason ?? 'send failed'}`, sms };
}

const publicView = (r: Row) => ({
  status: r.status === 'pending_confirm' && new Date(r.expires_at) < new Date() ? 'expired' : r.status,
  first_name: r.first_name, email: r.email, lang: r.lang, zip: r.payload.zip, street: r.payload.street,
  services: r.payload.services, lines: r.payload.lines, monthly_cents: r.monthly_cents, expires_at: r.expires_at, needs_email: !r.email,
});

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  if (req.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const action = String(body.action ?? '');

  if (action === 'get' || action === 'confirm') {
    const limited = await enforceRateLimit(req, { bucket: 'assisted-reservation', limit: 30, windowSeconds: 3600 });
    if (limited) return limited;
    const token = Token.safeParse(body.token);
    if (!token.success) return jsonResponse({ error: 'not_found' }, 404);
    const { data: row } = await admin.from('assisted_reservations').select('*').eq('token', token.data).maybeSingle();
    if (!row) return jsonResponse({ error: 'not_found' }, 404);
    if (action === 'get') return jsonResponse({ ok: true, ...publicView(row as Row) });
    const view = publicView(row as Row);
    if (view.status === 'confirmed') return jsonResponse({ ok: true, already: true, reservation_id: row.reservation_id });
    if (view.status !== 'pending_confirm') return jsonResponse({ error: view.status }, 410);
    if (body.terms !== true) return jsonResponse({ error: 'terms_required' }, 400);
    const ref = typeof body.scope_acceptance_ref === 'string' ? body.scope_acceptance_ref.slice(0, 80) : undefined;
    // An answering-service sign-up may arrive without an email; the caller supplies it here, once.
    if (!row.email) {
      const email = z.string().trim().toLowerCase().email().max(200).safeParse(body.email);
      if (!email.success) return jsonResponse({ error: 'email_required' }, 400);
      row.email = email.data; row.payload = { ...row.payload, email: email.data };
      await admin.from('assisted_reservations').update({ email: email.data, payload: row.payload, updated_at: new Date().toISOString() }).eq('id', row.id).eq('status', 'pending_confirm');
    }
    // A day taken over the phone that no Pro covers becomes "No preference" (Tidy Customer Care confirms the day), so the caller is never stopped here.
    const p = row.payload as { zip?: string; services?: string[]; preferred_day?: string };
    if (!noDayChosen(p.preferred_day)) {
      const { data: offered } = await admin.rpc('booking_days', { _zip: p.zip ?? '', _services: p.services ?? [] });
      if (!dayOffered(p.preferred_day, offered as number[] | null)) row.payload = { ...row.payload, preferred_day: 'No preference' };
    }
    const submit = await fetch(`${URL_}/functions/v1/reservation-submit`, {
      method: 'POST', headers: { Authorization: `Bearer ${KEY}`, apikey: KEY, 'Content-Type': 'application/json', 'x-forwarded-for': req.headers.get('x-forwarded-for') ?? `assisted-${row.id}` },
      body: JSON.stringify({ ...row.payload, page: 'founding', src: 'phone', sms_consent: body.sms_consent === true, scope_acceptance_ref: ref, is_test: row.is_test || undefined }),
    });
    const out = await submit.json().catch(() => ({}));
    if (!submit.ok || !out?.ok) {
      console.error(`[assisted-reservation] confirm failed [${submit.status}]`, JSON.stringify(out).slice(0, 400));
      return jsonResponse({ error: out?.error ?? 'confirm_failed', missing: out?.missing }, submit.status === 409 ? 409 : 502);
    }
    await admin.from('assisted_reservations').update({ status: 'confirmed', confirmed_at: new Date().toISOString(), reservation_id: out.id, updated_at: new Date().toISOString() }).eq('id', row.id).eq('status', 'pending_confirm');
    return jsonResponse({ ok: true, reservation_id: out.id, founding: out.founding, founding_number: out.founding_number ?? null, referral_code: out.referral_code ?? null });
  }

  const auth = await requireServiceOrAdmin(req); if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);

  if (action === 'create') {
    const parsed = Payload.safeParse(body.payload);
    if (!parsed.success) return jsonResponse({ error: parsed.error.flatten().fieldErrors }, 400);
    const p = parsed.data;
    // The answering-service path (service callers only): one sign-up per call, its own "saved" text, email optional.
    const fromMap = auth.kind === 'service_role' && body.src === 'map';
    const mapId = fromMap ? z.string().uuid().safeParse(body.map_message_id) : null;
    if (fromMap && !mapId?.success) return jsonResponse({ error: 'map_message_id required' }, 400);
    if (!fromMap && !p.email) return jsonResponse({ error: { email: ['Required'] } }, 400);
    if (mapId?.success) {
      const { data: prior } = await admin.from('assisted_reservations').select('id, token, lang, is_test').eq('map_message_id', mapId.data).maybeSingle();
      if (prior) return jsonResponse({ ok: true, id: prior.id, url: link(prior.token, prior.lang === 'es'), already: true, is_test: prior.is_test });
    }
    if (p.services.includes('detailing')) {
      const { data: car } = await admin.from('app_settings').select('value').eq('key', 'car_booking_enabled').maybeSingle();
      if (car?.value !== true) return jsonResponse({ error: 'car_care_not_open' }, 400);
    }
    const token = Array.from(crypto.getRandomValues(new Uint8Array(24))).map(x => x.toString(16).padStart(2, '0')).join('');
    const monthly = Math.round(p.lines.filter(l => l.size !== 'quote').reduce((n, l) => n + l.monthly, 0) * 100);
    const isTest = body.is_test === true || /^test/i.test(p.first_name);
    const { data: row, error } = await admin.from('assisted_reservations').insert({
      created_by: auth.userId, token, first_name: p.first_name, last_name: p.last_name, email: p.email.toLowerCase(), phone: p.phone, street: p.street, zip: p.zip, lang: p.lang,
      payload: p, monthly_cents: monthly, text_ok: body.text_ok === true, is_test: isTest, ...(mapId?.success ? { src: 'map', map_message_id: mapId.data } : {}),
    }).select('*').single();
    if (error) return jsonResponse({ error: error.message }, 500);
    const sent = await send(row as Row, false, !fromMap);
    await admin.from('assisted_reservations').update({ sent_at: new Date().toISOString() }).eq('id', row.id);
    return jsonResponse({ ok: true, id: row.id, url: link(token, p.lang === 'es'), ...sent, is_test: isTest });
  }

  if (action === 'cancel') {
    const id = z.string().uuid().safeParse(body.id);
    if (!id.success) return jsonResponse({ error: 'id required' }, 400);
    await admin.from('assisted_reservations').update({ status: 'canceled', updated_at: new Date().toISOString() }).eq('id', id.data).eq('status', 'pending_confirm');
    return jsonResponse({ ok: true });
  }

  if (action === 'tick') {
    const now = new Date();
    const { data: expired } = await admin.from('assisted_reservations').update({ status: 'expired', updated_at: now.toISOString() }).eq('status', 'pending_confirm').lt('expires_at', now.toISOString()).select('id');
    const { data: due } = await admin.from('assisted_reservations').select('*').eq('status', 'pending_confirm').is('reminded_at', null).lt('sent_at', new Date(now.getTime() - 24 * 3600 * 1000).toISOString()).gt('expires_at', now.toISOString()).limit(50);
    let reminded = 0;
    for (const row of due ?? []) {
      // Claim first so two ticks can never send the same reminder.
      const { data: claimed } = await admin.from('assisted_reservations').update({ reminded_at: now.toISOString() }).eq('id', row.id).is('reminded_at', null).select('id');
      if (!claimed?.length) continue;
      try { await send(row as Row, true); reminded++; } catch (e) { console.error('[assisted-reservation] reminder failed', String(e)); }
    }
    // Size confirmations (text with consent, else email) and the 20-hour owner alert ride this hourly tick.
    let size: unknown = null;
    try { size = await runSizeConfirmations(admin, now, body.size_dry_run === true); } catch (e) { size = { error: String(e) }; console.error('[assisted-reservation] size confirmations failed', String(e)); }
    // Book now (Dec 21 2026): card link 48 hours before a confirmed first visit, one reminder at 24 hours, then the owner alert;
    // and the first charge 24 hours after the first completed visit. `visit_dry_run` plans both without sending or charging.
    const dry = body.visit_dry_run === true;
    let firstVisit: unknown = null, firstCharge: unknown = null;
    try { firstVisit = await runFirstVisitSteps(admin, now, dry); } catch (e) { firstVisit = { error: String(e) }; console.error('[assisted-reservation] first-visit steps failed', String(e)); }
    try { firstCharge = await runFirstCharges(admin, now, dry); } catch (e) { firstCharge = { error: String(e) }; console.error('[assisted-reservation] first charges failed', String(e)); }
    return jsonResponse({ ok: true, expired: expired?.length ?? 0, reminded, size, first_visit: firstVisit, first_charge: firstCharge });
  }
  return jsonResponse({ error: 'unknown action' }, 400);
});
