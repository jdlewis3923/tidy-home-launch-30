// Sends the automatic size confirmation and raises the 20-hour owner alert. Called by the hourly
// assisted-reservation tick. Claim first (reservation_size_confirmations), then send; never test rows.
import { sendBrevoEmail } from './brevo-send.ts';
import { tidyEmailShell } from './email-brand.ts';
import { queueSms } from './sms-window.ts';
import { toE164 } from './member-followups.ts';
import { writeAlert } from './alerts.ts';
import { logEmail } from './reservation-emails.ts';
import { SIZE_CONFIRM_START, sizeAlertDue, sizeChannel, sizeMessage, sizeState, type SizeRow } from './size-confirm.ts';

const COLS = 'id,created_at,status,first_name,email,lang,services,monthly_cents,sms_consent,phone,zip,cleaning_verified_at,cleaning_verified_size,cleaning_size_confirmation,cleaning_confirm_token,lawn_verified_at,lawn_verified_size,lawn_size_confirmation,lawn_confirm_token';
const esc = (s: string) => s.replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);

// deno-lint-ignore no-explicit-any
export async function runSizeConfirmations(admin: any, now = new Date(), dryRun = false) {
  const { data: rows, error } = await admin.from('reservations').select(COLS).eq('status', 'reserved').eq('is_test_row', false).gte('created_at', SIZE_CONFIRM_START).order('created_at').limit(200);
  if (error) throw new Error(`size confirm read failed: ${error.message}`);
  const ids = (rows ?? []).map((r: SizeRow) => r.id);
  const { data: ledger } = ids.length ? await admin.from('reservation_size_confirmations').select('reservation_id,alerted_at,claimed_at').in('reservation_id', ids) : { data: [] };
  const seen = new Map<string, { alerted_at: string | null; claimed_at: string | null }>((ledger ?? []).map((l: { reservation_id: string; alerted_at: string | null; claimed_at: string | null }) => [l.reservation_id, l]));
  const out = { checked: ids.length, sent: 0, alerted: 0, failed: 0, plan: [] as unknown[] };

  for (const r of (rows ?? []) as (SizeRow & { email: string; zip: string | null })[]) {
    const prior = seen.get(r.id);
    if (prior?.claimed_at) continue;
    const state = sizeState(r);
    if (state === 'none') continue;

    if (state === 'waiting') {
      if (!sizeAlertDue(r, now) || prior?.alerted_at) continue;
      if (dryRun) { out.plan.push({ id: r.id, action: 'alert_owner' }); continue; }
      await admin.from('reservation_size_confirmations').upsert({ reservation_id: r.id, alerted_at: now.toISOString(), updated_at: now.toISOString() }, { onConflict: 'reservation_id' });
      const clean = (r.services ?? []).includes('cleaning') && !r.cleaning_verified_at;
      await writeAlert(admin, { level: 'action', category: 'reservations', title: `Size not confirmed after 20 hours: ${r.first_name ?? ''}`.trim(),
        body: `${r.first_name ?? 'A customer'} (${r.zip ?? ''}) reserved over 20 hours ago and the ${clean ? 'home' : 'lawn'} size is still unverified. The page promises a size confirmation within 24 hours. Verify it and the message sends itself.`,
        action_label: 'Verify size', action_url: clean ? '/admin/cleaning-verification' : '/admin/lawn-verification', dedupe_key: `size_confirm_overdue:${r.id}`, context: { reservation_id: r.id } });
      out.alerted++; continue;
    }

    const msg = sizeMessage(r); if (!msg) continue;
    const phone = toE164(r.phone);
    const { channel, releaseAt } = sizeChannel(r, !!phone, now);
    if (dryRun) { out.plan.push({ id: r.id, action: 'send', kind: msg.kind, channel, release_at: releaseAt?.toISOString() ?? null, sms: msg.sms, subject: msg.subject }); continue; }

    // Claim first so two ticks can never send the same confirmation.
    await admin.from('reservation_size_confirmations').upsert({ reservation_id: r.id }, { onConflict: 'reservation_id', ignoreDuplicates: true });
    const { data: claimed } = await admin.from('reservation_size_confirmations').update({ claimed_at: now.toISOString(), kind: msg.kind, channel, updated_at: now.toISOString() }).eq('reservation_id', r.id).is('claimed_at', null).select('reservation_id');
    if (!claimed?.length) continue;

    const detail: Record<string, unknown> = {};
    let ok = true;
    try {
      if (channel !== 'email' && phone && releaseAt) {
        const q = await queueSms(admin, { to_phone_e164: phone, body: msg.sms, idempotency_key: `size_confirm:${r.id}`, template_name: 'reservation_size_confirm', triggered_by: 'size-confirm' }, 'size_confirm', releaseAt);
        detail.sms = q.queued ? 'queued' : `error:${q.error ?? 'queue failed'}`; detail.sms_release_after = q.release_after;
        if (!q.queued) ok = false;
      }
      // Email carries it alone without consent, alongside a text that waits past 24 hours, or if the text could not be queued.
      if (channel !== 'sms' || !ok) {
        const es = r.lang === 'es';
        const html = tidyEmailShell({ member: true, heading: msg.subject, eyebrow: es ? 'Tu reserva' : 'Your reservation', bodyHtml: `<p>${esc(r.first_name ?? '')},</p><p>${esc(msg.text)}</p>`, ctaUrl: msg.cta, ctaLabel: msg.ctaLabel });
        const sent = await sendBrevoEmail({ to: { email: r.email, name: r.first_name ?? undefined }, marketing: false, subject: msg.subject, htmlContent: html, label: 'reservation-size-confirm', tags: ['reservation'], idempotencyKey: `size_confirm:${r.id}` });
        if (!sent.alreadySent) await logEmail(admin, 'reservation-size-confirm', r.email, msg.subject, sent, 'size-confirm');
        detail.email = sent.sent || sent.alreadySent ? 'sent' : `error:${sent.reason ?? 'send failed'}`;
        ok = !!(sent.sent || sent.alreadySent) || detail.sms === 'queued';
      }
    } catch (e) { ok = false; detail.error = e instanceof Error ? e.message : String(e); }

    await admin.from('reservation_size_confirmations').update({ state: ok ? 'sent' : 'failed', sent_at: ok ? now.toISOString() : null, detail, updated_at: new Date().toISOString() }).eq('reservation_id', r.id);
    if (ok) {
      out.sent++;
      await admin.from('admin_alerts').update({ resolved_at: now.toISOString() }).eq('dedupe_key', `size_confirm_overdue:${r.id}`).is('resolved_at', null).then(() => {}, () => {});
    } else {
      out.failed++;
      await writeAlert(admin, { level: 'warning', category: 'reservations', title: `Size confirmation did not send: ${r.first_name ?? ''}`.trim(), body: `The size is verified, but the confirmation message to ${r.first_name ?? 'the customer'} failed. Contact them directly. ${JSON.stringify(detail).slice(0, 300)}`, action_label: 'Open reservations', action_url: '/admin/reservations', dedupe_key: `size_confirm_failed:${r.id}`, context: { reservation_id: r.id } });
    }
  }
  return out;
}
