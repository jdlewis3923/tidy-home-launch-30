// Admin: bookings. 'confirm_first_visit' stores the confirmed first-visit date, window and Tidy Pro and
// sends nothing: the card link goes 48 hours before that visit from the hourly first-visit run.
// 'preview' renders that link email and text without sending or writing. 'convert' (send at once) is kept
// for the owner's manual use only and is no longer offered on the Bookings page.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { TIDY_SITE } from '../_shared/email-brand.ts';
import { queueSms, isWindowOpen, nextOpenWindow } from '../_shared/sms-window.ts';
import { toE164 } from '../_shared/member-followups.ts';
import { convertEmail, foundingConfirmEmail, logEmail } from '../_shared/reservation-emails.ts';
import { reservationScopeRows, reservationEmailGifts } from '../_shared/reservation-email-v2.ts';
import { loadLaunchConfig, easternTodayIso } from '../_shared/launch-config.ts';
import { launchScope } from '../_shared/launch.ts';
import { reservationEmailKey } from '../_shared/transactional-email-delivery.ts';
import { BOOKING_WEEKDAY_NAMES, isoWeekday } from '../_shared/booking-day.ts';
import { INVITE_HOURS, visitStart } from '../_shared/first-visit-timing.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const Body = z.object({
  action: z.enum(['preview', 'convert', 'confirm_first_visit', 'preview_design', 'test_design']), id: z.string().uuid(),
  /** The confirmed first-visit date. Required to confirm; a preview shows it when given. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  day: z.string().trim().min(3).max(30).optional(), window: z.string().trim().min(3).max(40), pro_first_name: z.string().trim().min(1).max(40),
}).superRefine((v, ctx) => {
  if (v.action === 'confirm_first_visit' && !v.date) ctx.addIssue({ code: 'custom', path: ['date'], message: 'Required' });
  if ((v.action === 'preview' || v.action === 'convert') && !v.date && !v.day) ctx.addIssue({ code: 'custom', path: ['day'], message: 'Required' });
});
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) => x.toString(16).padStart(2, '0')).join('');

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
  const auth = await requireServiceOrAdmin(req);
  if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ ok: false, error: 'invalid_body', details: parsed.error.flatten().fieldErrors }, 400);
  const b = { ...parsed.data, day: parsed.data.date ? BOOKING_WEEKDAY_NAMES[isoWeekday(parsed.data.date) - 1] ?? 'Sunday' : parsed.data.day! };
  const { data: r } = await admin.from('reservations').select('*').eq('id', b.id).maybeSingle();
  if (!r) return jsonResponse({ ok: false, error: 'not_found' }, 404);
  // Read-only previews and a narrowly owner-approved email test; never queue SMS or update the reservation.
  if (b.action === 'preview_design' || b.action === 'test_design') {
    if (r.id !== 'e49d88b6-e1c3-482f-8d64-47edfd2e8b6d') return jsonResponse({ok:false,error:'owner_test_reservation_required'},403);
    const cfg = await loadLaunchConfig(admin);
    const rows = await reservationScopeRows(admin, r.services ?? []);
    const {data: bl} = await admin.from('sched_blackouts').select('off_date').is('zip',null);
    const link = r.invite_token ? `${TIDY_SITE}/reserve/confirm/${r.invite_token}` : TIDY_SITE;
    const emailRow = await reservationEmailGifts(admin,r);
    const confirm = foundingConfirmEmail(emailRow,cfg,rows);
    const convert = convertEmail({...r,...emailRow},link,cfg,(bl??[]).map((x:{off_date:string})=>x.off_date),false,rows);
    if (b.action === 'preview_design') return jsonResponse({ok:true,reservation:confirm,convert});
    const results=[];
    for (const [name,msg] of [['reservation',confirm],['convert',convert]] as const) {
      const label=`reservation-v2-gmail-20261202-test:${r.id}:${name}`;
      const {data: prior} = await admin.from('email_send_log').select('brevo_message_id').eq('triggered_by',label).eq('status','sent').limit(1).maybeSingle();
      if (prior?.brevo_message_id) {results.push({template:name,messageId:prior.brevo_message_id,alreadySent:true});continue;}
      const subject=`[v2 test] ${msg.subject}`;
      const sent=await sendBrevoEmail({to:{email:'jdlewis3923@gmail.com',name:'Justin'},marketing:false,subject,htmlContent:msg.html,adminChannel:'test',label,tags:['reservation-v2-test']});
      await logEmail(admin,`reservation-v2-${name}`,'jdlewis3923@gmail.com',subject,sent,label);
      results.push({template:name,...sent});
      if(!sent.sent) return jsonResponse({ok:false,results},502);
    }
    return jsonResponse({ok:true,results});
  }
  if (r.status === 'converted' || r.status === 'canceled') return jsonResponse({ ok: false, error: `already_${r.status}` }, 409);
  if (b.action === 'convert' && (r.services ?? []).includes('cleaning')) {
    const { data: block, error } = await admin.rpc('cleaning_conversion_block', { r });
    if (error || block) return jsonResponse({ ok: false, error: block ?? 'cleaning_verification_check_failed' }, 409);
  }
  if (b.action === 'convert' && (r.services ?? []).includes('lawn')) {
    const { data: block, error } = await admin.rpc('lawn_conversion_block', { r });
    if (error || block) return jsonResponse({ ok: false, error: block ?? 'lawn_verification_check_failed' }, 409);
  }

  // Conversion dates live in launch_config. A service with no date (car care) is never open.
  // Cleaning/lawn convert on their date; a car part waits for the car date (the database enforces the same).
  const cfg = await loadLaunchConfig(admin);
  const today = easternTodayIso();
  const scopes = [...new Set(((r.services ?? []) as string[]).map(launchScope))];
  const isOpen = (s: string) => !!cfg[s as 'car']?.conversion_date && today >= (cfg[s as 'car']!.conversion_date as string);
  const hasCar = scopes.includes('car') || !!(r.quote as { carWashes?: unknown } | null)?.carWashes;
  const home = scopes.filter((s) => s !== 'car');
  if (b.action === 'convert') {
    if (home.some((s) => !isOpen(s))) return jsonResponse({ ok: false, error: 'conversion_not_open', opens: cfg[home[0] as 'cleaning']?.conversion_date }, 409);
    if (hasCar && !isOpen('car') && !home.length) return jsonResponse({ ok: false, error: 'car_care_conversion_not_open', opens: cfg.car?.conversion_date ?? null }, 409);
  }
  // Car care at capacity: the car part is on the priority list and never converts on its own.
  const carFull = hasCar && (r.car_waiting === true || ((r.waitlist_services ?? []) as string[]).includes('detailing'));
  if (b.action === 'convert' && carFull && !home.length) return jsonResponse({ ok: false, error: 'car_care_full' }, 409);
  const carWaiting: boolean | 'full' = hasCar && home.length > 0 ? (!isOpen('car') ? true : carFull ? 'full' : false) : false;
  const { data: bl } = await admin.from('sched_blackouts').select('off_date').is('zip', null);
  const blackouts = ((bl ?? []) as { off_date: string }[]).map((x) => String(x.off_date).slice(0, 10));

  // Confirm the first visit: store it and send nothing. The date must be a future day a Tidy Pro covers for
  // every service on the booking, on or after the internal earliest-visit day, and not a no-visit day.
  if (b.action === 'confirm_first_visit') {
    const date = b.date!;
    if (date <= today) return jsonResponse({ ok: false, error: 'date_must_be_future' }, 400);
    const earliest = scopes.filter((s) => s !== 'car' || !carFull).map((s) => cfg[s as 'car']?.first_visit_date ?? null);
    if (earliest.some((d) => !d)) return jsonResponse({ ok: false, error: 'no_start_date_set' }, 409);
    const first = (earliest as string[]).sort().at(-1)!;
    if (date < first) return jsonResponse({ ok: false, error: 'before_earliest_visit_day', earliest: first }, 409);
    if (blackouts.includes(date)) return jsonResponse({ ok: false, error: 'no_visit_day' }, 409);
    const covered = ((r.services ?? []) as string[]).filter((s) => !(carFull && launchScope(s) === 'car'));
    const { data: offered, error: daysErr } = await admin.rpc('booking_days', { _zip: r.zip, _services: covered });
    if (daysErr) return jsonResponse({ ok: false, error: 'day_check_failed' }, 500);
    if (!((offered ?? []) as number[]).includes(isoWeekday(date))) return jsonResponse({ ok: false, error: 'day_not_covered', offered: offered ?? [] }, 409);
    const { error: saveErr } = await admin.from('reservations').update({ first_visit_on: date, assigned_day: b.day, assigned_window: b.window, assigned_pro_first_name: b.pro_first_name }).eq('id', r.id);
    if (saveErr) return jsonResponse({ ok: false, error: saveErr.message }, 409);
    const linkAt = new Date(visitStart(date, b.window).getTime() - INVITE_HOURS * 3_600_000);
    await admin.from('admin_workday_events').insert({ event_type: 'first_visit_confirmed', actor_type: 'admin', actor_user_id: auth.userId, title: `First visit confirmed · ${r.first_name}`, detail: `${b.day} ${date}, ${b.window} with ${b.pro_first_name} · nothing sent · card link goes 48 hours before`, action_url: '/admin/reservations', metadata: { reservation_id: r.id } });
    return jsonResponse({ ok: true, first_visit_on: date, day: b.day, sent: 'nothing', link_sends_at: linkAt.toISOString() });
  }

  const t = r.invite_token ?? token();
  const link = `${TIDY_SITE}/reserve/confirm/${t}`;
  const msg = convertEmail({ ...r, ...await reservationEmailGifts(admin,r), first_visit_on: b.date ?? r.first_visit_on ?? null, assigned_day: b.day, assigned_window: b.window, assigned_pro_first_name: b.pro_first_name, services: r.services ?? [] }, link, cfg, blackouts, carWaiting, await reservationScopeRows(admin, r.services ?? []));
  if (b.action === 'preview') return jsonResponse({ ok: true, to: r.email, phone: r.phone, subject: msg.subject, html: msg.html, sms: msg.sms, first_visit: msg.first_visit, car_waiting: !!carWaiting });

  const { error: upErr } = await admin.from('reservations').update({ invite_token: t, invited_at: new Date().toISOString(), status: 'invited', assigned_day: b.day, assigned_window: b.window, assigned_pro_first_name: b.pro_first_name, ...(b.date ? { first_visit_on: b.date } : {}) }).eq('id', r.id);
  if (upErr) return jsonResponse({ ok: false, error: upErr.message }, 409);
  const sent = await sendBrevoEmail({ to: { email: r.email, name: r.first_name }, marketing: false, subject: msg.subject, htmlContent: msg.html, label: 'reservation-convert', tags: ['reservation'], idempotencyKey: reservationEmailKey('convert', r.id, r.email, { day: b.day, window: b.window, pro: b.pro_first_name }) });
  if (!sent.alreadySent) await logEmail(admin, 'reservation-convert', r.email, msg.subject, sent, 'reservation-admin');
  let sms: string = 'no_consent';
  const phone = toE164(r.phone);
  if (phone && r.sms_consent) {
    const now = new Date();
    const q = await queueSms(admin, { to_phone_e164: phone, body: msg.sms, idempotency_key: `reservation_convert:${r.id}:${t.slice(0, 8)}:${b.day}:${b.window}`, template_name: 'reservation_convert', triggered_by: 'reservation-admin' }, 'reservation_convert', isWindowOpen(now) ? now : nextOpenWindow(now));
    sms = q.queued ? 'queued' : (q.error ?? 'failed');
  }
  await admin.from('admin_workday_events').insert({ event_type: 'reservation_invited', actor_type: 'admin', actor_user_id: auth.userId, title: `Convert sent · ${r.first_name}`, detail: `${b.day}, ${b.window} with ${b.pro_first_name} · email ${sent.sent ? 'sent' : sent.reason} · text ${sms}`, action_url: '/admin/reservations', metadata: { reservation_id: r.id } });
  return jsonResponse({ ok: sent.sent, email: sent.alreadySent ? 'already_sent' : sent.sent ? 'sent' : sent.reason, sms, link });
});
