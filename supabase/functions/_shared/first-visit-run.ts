// First-visit card link, reminder and owner alert (owner, Dec 21 2026). Rides the hourly
// assisted-reservation tick. Rules in `first-visit-timing`; one claim per booking, step and date in
// `reservation_visit_sends`, written before anything is sent. Never test rows, except one named test booking
// (`test`, owner acceptance only): its steps are claimed and returned in `plan`, and nothing is sent or alerted.
import { sendBrevoEmail } from './brevo-send.ts';
import { tidyEmailShell, TIDY_SITE } from './email-brand.ts';
import { queueSms, isWindowOpen, nextOpenWindow } from './sms-window.ts';
import { toE164 } from './member-followups.ts';
import { writeAlert } from './alerts.ts';
import { convertEmail, convertReminder, logEmail, visitDayLabel } from './reservation-emails.ts';
import { reservationScopeRows, reservationEmailGifts } from './reservation-email-v2.ts';
import { loadLaunchConfig, easternTodayIso } from './launch-config.ts';
import { launchScope } from './launch.ts';
import { visitStart, visitStepDue, type VisitStep } from './first-visit-timing.ts';

const esc = (s: string) => s.replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) => x.toString(16).padStart(2, '0')).join('');

// deno-lint-ignore no-explicit-any
export async function runFirstVisitSteps(admin: any, now = new Date(), dryRun = false, test?: { reservationId: string }) {
  const today = easternTodayIso();
  let q = admin.from('reservations').select('*').in('status', ['reserved', 'invited']).not('first_visit_on', 'is', null).gte('first_visit_on', today);
  q = test ? q.eq('id', test.reservationId).eq('is_test_row', true) : q.eq('is_test_row', false);
  const { data: rows, error } = await q.order('first_visit_on').limit(200);
  if (error) throw new Error(`first visit read failed: ${error.message}`);
  const out = { checked: rows?.length ?? 0, invited: 0, reminded: 0, alerted: 0, blocked: 0, failed: 0, plan: [] as unknown[] };
  if (!rows?.length) return out;
  const { data: ledger } = await admin.from('reservation_visit_sends').select('reservation_id,kind,first_visit_on').in('reservation_id', rows.map((r: { id: string }) => r.id));
  const sentFor = (id: string, date: string) => ((ledger ?? []) as { reservation_id: string; kind: VisitStep; first_visit_on: string }[])
    .filter(l => l.reservation_id === id && String(l.first_visit_on).slice(0, 10) === date).map(l => l.kind);
  let cfg: Awaited<ReturnType<typeof loadLaunchConfig>> | null = null;
  let blackouts: string[] | null = null;

  // deno-lint-ignore no-explicit-any
  for (const r of rows as any[]) {
    const date = String(r.first_visit_on).slice(0, 10);
    const step = visitStepDue(r, sentFor(r.id, date), now);
    if (!step) continue;
    const es = r.lang === 'es';
    const day = visitDayLabel(r, es);
    if (dryRun && !test) { out.plan.push({ id: r.id, step, first_visit_on: date }); continue; }

    if (step === 'invite') {
      // The same gates as a manual send: verified sizes and an open service, checked before anything is claimed.
      const services = (r.services ?? []) as string[];
      let block: string | null = null;
      if (services.includes('cleaning')) { const { data, error: e } = await admin.rpc('cleaning_conversion_block', { r }); block = e ? 'cleaning_verification_check_failed' : data ?? null; }
      if (!block && services.includes('lawn')) { const { data, error: e } = await admin.rpc('lawn_conversion_block', { r }); block = e ? 'lawn_verification_check_failed' : data ?? null; }
      cfg ??= await loadLaunchConfig(admin);
      const scopes = [...new Set(services.map(launchScope))];
      const isOpen = (s: string) => !!cfg![s as 'car']?.conversion_date && today >= (cfg![s as 'car']!.conversion_date as string);
      const home = scopes.filter(s => s !== 'car');
      const hasCar = scopes.includes('car');
      const carFull = hasCar && (r.car_waiting === true || ((r.waitlist_services ?? []) as string[]).includes('detailing'));
      if (!block && home.some(s => !isOpen(s))) block = 'conversion_not_open';
      if (!block && hasCar && !home.length && (!isOpen('car') || carFull)) block = carFull ? 'car_care_full' : 'car_care_conversion_not_open';
      if (!block && (!r.assigned_window || !r.assigned_pro_first_name)) block = 'visit_details_missing';
      if (block) {
        out.blocked++;
        if (test) { out.plan.push({ id: r.id, step, first_visit_on: date, blocked: block }); continue; }
        await writeAlert(admin, { level: 'action', category: 'reservations', tier: 'urgent', title: `Card link not sent: ${r.first_name ?? ''}`.trim(),
          body: `${r.first_name ?? 'A customer'}'s first visit is ${day}, but the card link could not go out (${block}). Fix it in Bookings and the link sends itself on the next hourly check.`,
          action_label: 'Open bookings', action_url: '/admin/reservations', dedupe_key: `first_visit_blocked:${r.id}:${date}`, context: { reservation_id: r.id, block } });
        continue;
      }
    }

    // Claim first so two ticks can never send the same step.
    if (!dryRun) {
      const { error: claimErr } = await admin.from('reservation_visit_sends').insert({ reservation_id: r.id, kind: step, first_visit_on: date, state: 'claimed' });
      if (claimErr) continue;
    }

    const detail: Record<string, unknown> = {};
    let ok = true;
    try {
      if (step === 'alert') {
        const alert: Parameters<typeof writeAlert>[1] = { level: 'critical', category: 'reservations', tier: 'urgent', title: `No card confirmed: ${r.first_name ?? ''} · ${day}`.trim(),
          body: `${r.first_name ?? 'A customer'} (${r.zip ?? ''}) has a first visit on ${day} and has not confirmed a card after the link and one reminder. No Tidy Pro is sent without a confirmed card.`,
          what: `${r.first_name ?? 'A customer'} has not confirmed a card for the first visit on ${day}.`, why_today: 'The visit is within 12 hours.', if_ignored: 'The visit cannot be sent to a Tidy Pro.',
          action_label: 'Open bookings', action_url: '/admin/reservations', dedupe_key: `first_visit_no_card:${r.id}:${date}`, context: { reservation_id: r.id, phone: r.phone } };
        if (test) out.plan.push({ id: r.id, step, first_visit_on: date, owner_alert: { tier: 'urgent', title: alert.title, body: alert.body } });
        else await writeAlert(admin, alert);
        out.alerted++;
      } else {
        const t = r.invite_token ?? token();
        const link = `${TIDY_SITE}/reserve/confirm/${t}`;
        if (step === 'invite' && !dryRun) {
          const { error: upErr } = await admin.from('reservations').update({ invite_token: t, invited_at: now.toISOString(), status: 'invited' }).eq('id', r.id);
          if (upErr) throw new Error(upErr.message);
        }
        const start = visitStart(date, r.assigned_window);
        let subject: string, html: string, sms: string;
        if (step === 'invite') {
          blackouts ??= (((await admin.from('sched_blackouts').select('off_date').is('zip', null)).data ?? []) as { off_date: string }[]).map(x => String(x.off_date).slice(0, 10));
          const services = (r.services ?? []) as string[];
          const home = services.filter(s => launchScope(s) !== 'car');
          const carFull = r.car_waiting === true || ((r.waitlist_services ?? []) as string[]).includes('detailing');
          const carWaiting: boolean | 'full' = services.length > home.length && home.length > 0 ? (carFull ? 'full' : !(cfg!.car?.conversion_date && today >= cfg!.car.conversion_date) ? true : false) : false;
          const msg = convertEmail({ ...r, ...await reservationEmailGifts(admin, r), services }, link, cfg!, blackouts, carWaiting, await reservationScopeRows(admin, services));
          subject = msg.subject; html = msg.html; sms = msg.sms;
        } else {
          const msg = convertReminder(r, link);
          subject = msg.subject; sms = msg.sms;
          html = tidyEmailShell({ member: true, noAsk: true, lang: es ? 'es' : 'en', heading: msg.subject, eyebrow: es ? 'Tu visita' : 'Your visit', bodyHtml: `<p>${esc(msg.text)}</p>`, ctaUrl: msg.cta, ctaLabel: msg.ctaLabel });
        }
        const key = `first_visit_${step}:${r.id}:${date}`;
        if (test) {
          const to = toE164(r.phone);
          out.plan.push({ id: r.id, step, first_visit_on: date, link, email: { to: r.email, subject, text: html.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#\d+;|&\w+;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500) },
            text: to && r.sms_consent ? { to, body: sms, releases_at: (isWindowOpen(now) ? now : nextOpenWindow(now)).toISOString() } : { skipped: 'no_consent', body: sms } });
          if (step === 'invite') out.invited++; else out.reminded++;
          if (!dryRun) await admin.from('reservation_visit_sends').update({ state: 'sent', detail: { email: 'test_not_sent', sms: 'test_not_sent' } }).eq('reservation_id', r.id).eq('kind', step).eq('first_visit_on', date);
          continue;
        }
        const sent = await sendBrevoEmail({ to: { email: r.email, name: r.first_name ?? undefined }, marketing: false, messagePurpose: 'customer_transactional', subject, htmlContent: html, label: `first-visit-${step}`, tags: ['reservation'], idempotencyKey: key });
        if (!sent.alreadySent) await logEmail(admin, `first-visit-${step}`, r.email, subject, sent, 'first-visit-run');
        detail.email = sent.sent || sent.alreadySent ? 'sent' : `error:${sent.reason ?? 'send failed'}`;
        const phone = toE164(r.phone);
        if (phone && r.sms_consent) {
          // Quiet hours apply; a text that would release after the visit starts is cancelled, never sent late.
          const q = await queueSms(admin, { to_phone_e164: phone, body: sms, idempotency_key: key, template_name: step === 'invite' ? 'reservation_convert' : 'reservation_convert_reminder', triggered_by: 'first-visit-run', expires_at: start.toISOString() }, `first_visit_${step}`, isWindowOpen(now) ? now : nextOpenWindow(now));
          detail.sms = q.queued ? 'queued' : `error:${q.error ?? 'queue failed'}`;
        } else detail.sms = 'no_consent';
        ok = detail.email === 'sent' || detail.sms === 'queued';
        if (ok) { if (step === 'invite') out.invited++; else out.reminded++; }
        await admin.from('admin_workday_events').insert({ event_type: step === 'invite' ? 'reservation_invited' : 'reservation_reminded', actor_type: 'system', title: `${step === 'invite' ? 'Card link sent' : 'Card reminder sent'} · ${r.first_name}`, detail: `${day}, ${r.assigned_window} · email ${detail.email} · text ${detail.sms}`, action_url: '/admin/reservations', metadata: { reservation_id: r.id } }).then(() => {}, () => {});
      }
    } catch (e) { ok = false; detail.error = e instanceof Error ? e.message : String(e); }

    if (dryRun) continue;
    await admin.from('reservation_visit_sends').update({ state: ok ? 'sent' : 'failed', detail }).eq('reservation_id', r.id).eq('kind', step).eq('first_visit_on', date);
    if (test) continue;
    if (ok) await admin.from('admin_alerts').update({ resolved_at: now.toISOString() }).eq('dedupe_key', `first_visit_blocked:${r.id}:${date}`).is('resolved_at', null).then(() => {}, () => {});
    else {
      out.failed++;
      await writeAlert(admin, { level: 'warning', category: 'reservations', tier: 'urgent', title: `First-visit message did not send: ${r.first_name ?? ''}`.trim(), body: `The ${step === 'invite' ? 'card link' : step} for ${r.first_name ?? 'the customer'}'s first visit on ${day} failed. Contact them directly. ${JSON.stringify(detail).slice(0, 300)}`, action_label: 'Open bookings', action_url: '/admin/reservations', dedupe_key: `first_visit_failed:${r.id}:${date}:${step}`, context: { reservation_id: r.id } });
    }
  }
  return out;
}
