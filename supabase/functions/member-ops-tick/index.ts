import { referralEmailShare } from '../_shared/referral-email-share.ts';
import '../_shared/http.ts';
import { GOOGLE_REVIEW_URL } from '../_shared/review-request.ts';
import { memberPhotoSeconds } from '../_shared/visit-photo-access.ts';
// Tidy — daily member operations.
// 1. member_ops_tick(): expires unused monthly gifts, grants this month's, reminds
//    with 5 days left, schedules car wash jobs, raises unassigned-car-wash alerts.
//    Every one of those is a database write first.
// 2. Then sends pending member notifications by email. A failed email only marks
//    the notification row failed — it never rolls back a gift, a job or a grant.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { isCronAuthorized } from '../_shared/cron-auth.ts';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { tidyEmailShell } from '../_shared/email-brand.ts';
import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { applyMemberCredit } from '../_shared/member-credits.ts';
import { appreciationStatusSweep, appreciationSweep } from '../_shared/appreciation.ts';
import { RENEWAL_NOTICE_DAYS, yearlyPriceCents } from '../_shared/prepaid-year.ts';
import { stripeSecretKey } from '../_shared/stripe-mode.ts';
import { oldGiftEmailStops } from '../_shared/member-expansion.ts';
import { loadFlags } from '../_shared/member-expansion-run.ts';
import { runGrowthTick } from '../_shared/growth-asks.ts';
import { messageIdentity } from '../_shared/message-identity.ts';
import { withCronCompletion } from '../_shared/cron-completion.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

Deno.serve(withCronCompletion(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  try {
    // Scheduled calls present the Vault service key (x-cron-key); accept it, else require service/admin.
    const cronOk = await isCronAuthorized(req);
    const auth = cronOk ? { ok: true as const, status: 200, error: '' } : await requireServiceOrAdmin(req);
    if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
    const body = await req.json().catch(() => ({}));

    if (body?.growth_dry_run) return jsonResponse({ ok: true, growth: await runGrowthTick(admin, new Date(), true) });

    let tick: unknown = null;
    let paymentTick: unknown = null;
    if (!body?.dispatch_only) {
      const { data, error } = await admin.rpc('member_ops_tick');
      if (error) throw new Error(`member_ops_tick: ${error.message}`);
      tick = data;
      // Day-7 unpaid visits pause / paid-again visits resume (Member Guide).
      const { data: pt, error: ptErr } = await admin.rpc('payment_pause_tick');
      if (ptErr) throw new Error(`payment_pause_tick: ${ptErr.message}`);
      paymentTick = pt;

      // Prepaid Year: 45 days before renewal, tell the member the date and
      // amount with links to switch to monthly or cancel. One notice per
      // renewal, tracked on the subscription row.
      const noticeBefore = new Date(Date.now() + RENEWAL_NOTICE_DAYS * 86_400_000).toISOString();
      const { data: renewing } = await admin.from('subscriptions')
        .select('id, user_id, current_period_end, monthly_total_cents, annual_notice_sent_for')
        .eq('billing_period', 'yearly')
        .eq('status', 'active')
        .not('current_period_end', 'is', null)
        .lte('current_period_end', noticeBefore)
        .gt('current_period_end', new Date().toISOString());
      for (const s of renewing ?? []) {
        const renewDate = String(s.current_period_end).slice(0, 10);
        if (s.annual_notice_sent_for === renewDate) continue; // one notice per renewal
        const amount = yearlyPriceCents(s.monthly_total_cents ?? 0);
        const { data: prof } = await admin.from('profiles').select('language').eq('user_id', s.user_id).maybeSingle();
        const es = String(prof?.language ?? 'en').trim() === 'es';
        const pretty = new Date(s.current_period_end).toLocaleDateString(es ? 'es-US' : 'en-US', { timeZone: 'America/New_York', month: 'long', day: 'numeric', year: 'numeric' });
        const { error: insErr } = await admin.from('member_notifications').insert({
          user_id: s.user_id,
          kind: 'annual_renewal_notice',
          title: es ? 'Tu año prepagado se renueva pronto' : 'Your prepaid year renews soon',
          body: es
            ? `Tu plan anual se renueva el ${pretty} por $${(amount / 100).toFixed(2)}. ¿Quieres cambiar a mensual o cancelar? Abre tu cuenta antes de esa fecha: jointidy.co/account`
            : `Your annual plan renews on ${pretty} for $${(amount / 100).toFixed(2)}. Want to switch to monthly or cancel instead? Open your account before that date: jointidy.co/account`,
        });
        if (!insErr) {
          await admin.from('subscriptions').update({ annual_notice_sent_for: renewDate }).eq('id', s.id);
        }
      }
    }

    // Growth asks (referral / review+Nextdoor / bundle / pre-visit add-on), governed.
    let growth: unknown = null;
    if (!body?.dispatch_only) {
      try { growth = await runGrowthTick(admin, new Date(), !!body?.growth_dry_run); }
      catch (e) { growth = { error: (e as Error).message }; }
    }

    // Referral program: credits waiting on a referrer who had only reserved, and friends who prepaid the year.
    let referralCredits: unknown = null;
    try { const { data, error } = await admin.rpc('referral_credits_tick'); referralCredits = error ? { error: error.message } : data; }
    catch (e) { referralCredits = { error: (e as Error).message }; }

    // Retry pending member credits (e.g. Stripe was unreachable at skip time).
    let creditsApplied = 0;
    let appreciation: Record<string, unknown> | null = null;
    const stripeKey = stripeSecretKey();
    if (stripeKey) {
      const stripe = new Stripe(stripeKey, {
        apiVersion: '2024-12-18.acacia',
        httpClient: Stripe.createFetchHttpClient(),
      });
      const { data: pendingCredits } = await admin.from('member_credits')
        .select('id, user_id, amount_cents, kind, note')
        .eq('status', 'pending')
        .order('created_at').limit(100);
      for (const c of pendingCredits ?? []) {
        const r = await applyMemberCredit(stripe, admin, c);
        if (r.applied) creditsApplied++;
      }
      // Tidy Appreciation: catch any plan whose month-two 10% was not attached by the webhook.
      try { appreciation = await appreciationSweep(stripe, admin); } catch (e) { appreciation = { error: (e as Error).message }; }
      // Eligibility decisions: end the 10% after the 7-day notice; re-apply a benefit an admin restored.
      try { appreciation = { ...(appreciation ?? {}), status: await appreciationStatusSweep(stripe, admin) }; } catch (e) { appreciation = { ...(appreciation ?? {}), status_error: (e as Error).message }; }
    }

    const { data: pending } = await admin.from('member_notifications')
      .select('id, user_id, kind, title, body, email_attempts')
      .in('email_status', ['pending', 'failed']).lt('email_attempts', 3)
      .order('created_at').limit(200);

    const expansion = await loadFlags(admin);
    let sent = 0, failed = 0;
    for (const n of pending ?? []) {
      // The new monthly gift email owns this message once it is on; the note stays in the member's account.
      if (oldGiftEmailStops(expansion, n)) { await admin.from('member_notifications').update({ email_status: 'skipped', email_error: 'new gift email is on' }).eq('id', n.id); continue; }
      let status: 'sent' | 'failed' | 'skipped' = 'failed';
      let err: string | null = null;
      try {
        const { data: u } = await admin.auth.admin.getUserById(n.user_id);
        const email = u?.user?.email;
        const { data: prof } = await admin.from('profiles').select('language').eq('user_id', n.user_id).maybeSingle();
        const es = String(prof?.language ?? 'en').trim() === 'es';
        const SCHED = ['day_confirmed', 'pro_changed', 'visit_moved', 'waitlist_offer', 'day_change_needed', 'moved_to_waitlist', 'visit_reminder', 'choose_day'];
        const toSchedule = SCHED.includes(n.kind);
        const {data:shareProfile} = await admin.from('profiles').select('referral_code,language').eq('user_id',n.user_id).maybeSingle();
        const share = n.kind==='photo_report' ? referralEmailShare(shareProfile?.referral_code ?? '', shareProfile?.language==='es'?'es':'en') : '';
        const isReview = n.kind === 'review_request';
        let collage = '';
        if (isReview) {
          const { data: last } = await admin.from('jobber_visits').select('before_photos,after_photos,completed_at').eq('user_id', n.user_id).eq('status', 'complete').order('completed_at', { ascending: false }).limit(1).maybeSingle();
          const seconds = memberPhotoSeconds(last?.completed_at, Date.now(), 30 * 86400);
          const pick = async (list: unknown) => { const u = (Array.isArray(list) ? list : [])[0]; if (!u || !seconds) return null; const str = String(u); return str.startsWith('storage:') ? (await admin.storage.from('visit-photos').createSignedUrl(str.slice(8), seconds)).data?.signedUrl ?? null : null; };
          const [b, a] = [await pick(last?.before_photos), await pick(last?.after_photos)];
          if (b && a) collage = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="50%" style="padding:4px"><img src="${esc(b)}" alt="Before" width="100%" style="border-radius:8px;display:block"></td><td width="50%" style="padding:4px"><img src="${esc(a)}" alt="After" width="100%" style="border-radius:8px;display:block"></td></tr></table>`;
        }
        if (!email) { status = 'skipped'; err = 'no email'; }
        else {
          const res = await sendBrevoEmail({
            to: [{ email }],
            marketing: false,
            subject: n.title,
            htmlContent: tidyEmailShell({ member: true,
              heading: esc(n.title),
              eyebrow: 'Tidy Home Concierge',
              artTopic: n.kind.startsWith('car_wash') ? 'car care' : 'visit',
              bodyHtml: `${collage}<p style="font:16px/1.55 Arial,sans-serif;color:#334155">${esc(n.body)}</p>${share}`,
              ctaUrl: isReview ? GOOGLE_REVIEW_URL : toSchedule ? 'https://jointidy.co/dashboard/schedule' : 'https://jointidy.co/account',
              ctaLabel: isReview ? (es ? 'Escribir una reseña' : 'Write a review') : toSchedule ? (es ? 'Abrir mi horario' : 'Open your schedule') : (es ? 'Abrir mi cuenta' : 'Open your account'),
            }),
            tags: ['member-notification', n.kind],
            label: `member-${n.kind}`,
            idempotencyKey: messageIdentity('member-notification', n.id, n.kind),
          });
          status = res.sent ? 'sent' : 'failed';
          err = res.sent ? null : (res.reason ?? 'unknown');
        }
      } catch (e) { err = e instanceof Error ? e.message : String(e); }
      await admin.from('member_notifications').update({
        email_status: status, email_error: err, email_attempts: (n.email_attempts ?? 0) + 1,
      }).eq('id', n.id);
      if (status === 'sent') sent++; else if (status === 'failed') failed++;
    }
    if (failed > 0) {
      await admin.from('integration_logs').insert({ source: 'internal', event: 'member_ops_tick.notification_email_failed', status: 'error', error_message: `${failed} member emails failed` }).then(() => {}, () => {});
    }
    return jsonResponse({ ok: true, tick, payment_tick: paymentTick, sent, failed, credits_applied: creditsApplied, appreciation, referral_credits: referralCredits, growth });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[member-ops-tick]', msg);
    return jsonResponse({ ok: false, error: msg }, 500);
  }
}));
