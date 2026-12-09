// Tidy — Give $50 / Get $50 follow-ups on day 3 and day 10 of a reservation that has not referred anyone.
// Due rows come from referral_nudges_due (real, not cancelled, no referred sign-up, not already claimed).
// One claim row in referral_nudge_sends = one email and, with consent, one text. Nothing is sent outside
// the 8 AM-6 PM ET Monday-Saturday window: a closed window waits for the next run.
import { sendBrevoEmail } from './brevo-send.ts';
import { isWindowOpen, queueSms } from './sms-window.ts';
import { toE164 } from './member-followups.ts';
import { nudgeKind, nudgeSms } from './referral-share.ts';
import { referralNudgeEmail } from './referral-nudge-email.ts';

// deno-lint-ignore no-explicit-any
export async function runReferralNudges(db: any, now = new Date()) {
  const out = { closed: false, claimed: 0, emails_sent: 0, sms_queued: 0, skipped: 0, errors: [] as string[] };
  if (!isWindowOpen(now)) return { ...out, closed: true };
  const { data: rows, error } = await db.rpc('referral_nudges_due', { _limit: 40 });
  if (error) { out.errors.push(error.message); return out; }
  for (const r of rows ?? []) {
    const kind = nudgeKind(r.created_at, now);
    if (!kind || kind !== r.kind || !r.referral_code) { out.skipped++; continue; }
    const { data: claim, error: claimError } = await db.from('referral_nudge_sends').insert({ reservation_id: r.reservation_id, kind }).select('id').maybeSingle();
    if (claimError || !claim) { out.skipped++; continue; } // already claimed by another run
    out.claimed++;
    const lang = r.lang === 'es' ? 'es' : 'en';
    let emailStatus = 'skipped'; let smsStatus = 'skipped'; const detail: Record<string, unknown> = {};
    try {
      if (r.email) {
        const em = referralNudgeEmail(lang, r.first_name ?? '', r.referral_code);
        const res = await sendBrevoEmail({ to: { email: r.email, name: r.first_name ?? undefined }, marketing: true, subject: em.subject, htmlContent: em.html, label: 'referral-nudge', tags: ['referral-nudge'], idempotencyKey: `referral-nudge:${kind}:${r.reservation_id}` });
        emailStatus = res.sent || res.alreadySent ? 'sent' : res.reason === 'blacklisted' ? 'unsubscribed' : 'failed';
        if (emailStatus === 'failed') detail.email_error = res.reason ?? 'send failed';
        if (emailStatus === 'sent') out.emails_sent++;
      }
    } catch (e) { emailStatus = 'failed'; detail.email_error = (e as Error).message; }
    try {
      const phone = r.sms_consent ? toE164(r.phone) : null;
      if (phone) {
        const q = await queueSms(db, { to_phone_e164: phone, body: nudgeSms(lang, r.referral_code), idempotency_key: `referral_nudge:${kind}:${r.reservation_id}`, template_name: 'referral_nudge', triggered_by: 'referral-nudge' }, 'referral_nudge', now);
        smsStatus = q.queued ? 'queued' : 'failed';
        if (!q.queued) detail.sms_error = q.error ?? 'queue failed';
        if (q.queued) out.sms_queued++;
      }
    } catch (e) { smsStatus = 'failed'; detail.sms_error = (e as Error).message; }
    await db.from('referral_nudge_sends').update({ email_status: emailStatus, sms_status: smsStatus, detail, updated_at: new Date().toISOString() }).eq('id', claim.id);
    for (const channel of [emailStatus === 'sent' ? 'email' : null, smsStatus === 'queued' ? 'sms' : null]) {
      if (channel) await db.from('founding_events').insert({ session_id: r.session_id ?? `res-${r.reservation_id}`, event: 'referral_nudge_sent', src: r.src ?? null, zip: r.zip, lang, reservation_id: r.reservation_id, detail: { kind, channel } }).then(() => {}, () => {});
    }
    if (emailStatus === 'failed' || smsStatus === 'failed') {
      out.errors.push(`${r.reservation_id}:${kind}`);
      await db.from('integration_logs').insert({ source: 'internal', event: 'referral_nudge.send_failed', status: 'error', error_message: String(detail.email_error ?? detail.sms_error ?? ''), detail: { reservation_id: r.reservation_id, kind } }).then(() => {}, () => {});
    }
  }
  return out;
}
