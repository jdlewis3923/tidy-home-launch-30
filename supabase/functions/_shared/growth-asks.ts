// Member growth asks, run once a day from member-ops-tick (7:30 AM ET):
//   - referral text after visits 1 and 2 (no open redo)
//   - Google review + Nextdoor ask after visit 2 (text + email, once)
//   - bundle offer after visit 4: off unless app_settings growth_asks.bundle_offer_enabled is true
//   - pre-visit add-on text the evening before a visit (max once a month)
// Every send passes promoAllowed() (2 texts / 4 emails per 30 days; paused after
// a redo, low rating or failed payment). Texts are parked in sms_outbox, which
// enforces quiet hours. Completions come from Jobber visits (schedule of
// record), falling back to website visits. dry_run returns decisions only.
// deno-lint-ignore-file no-explicit-any
import { queueSms } from './sms-window.ts';
import { preferenceAllows } from './sms-policy.ts';
import { sendBrevoEmail } from './brevo-send.ts';
import { tidyEmailShell, emailButton, TIDY_SITE } from './email-brand.ts';
import { eveningET, toE164 } from './member-followups.ts';
import { asksForVisit, bundleOfferEnabled, promoAllowed, addonTextAllowed, pickAddon, type GrowthAsk, type PromoChannel } from './growth-rules.ts';
import { journeySpacingHolds } from './member-expansion-run.ts';
import { tappedGoogle } from './review-request.ts';
import { BILLED_MONTHLY, SHINE_MONTHLY } from './pricing-canon.ts';

const DAY = 86_400_000;
export const NEXTDOOR_URL = 'https://nextdoor.com/page/tidy-home-services/';
const RECENT_DAYS = 3; // only react to completions from the last 3 days (no backfill blasts)
const SVC_NAME: Record<string, [string, string]> = { cleaning: ['house cleaning', 'limpieza de casa'], lawn: ['lawn care', 'cuidado de la grama'], detailing: ['car care', 'cuidado del carro'] };
const norm = (s: string) => (['car', 'car_care', 'shine', 'detailing'].includes(s) ? 'detailing' : s);
const ymd = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

function bundlePick(services: string[], size: number): { service: string; monthly: number } | null {
  const has = new Set(services.map(norm));
  const s = (Math.min(3, Math.max(1, size || 1))) as 1 | 2 | 3;
  if (!has.has('lawn')) return { service: 'lawn', monthly: BILLED_MONTHLY.lawn[s].monthly };
  if (!has.has('cleaning')) return { service: 'cleaning', monthly: BILLED_MONTHLY.cleaning[s].monthly };
  if (!has.has('detailing')) return { service: 'detailing', monthly: SHINE_MONTHLY[s] };
  return null;
}

async function memberContext(admin: any, userId: string, now: Date) {
  const since = new Date(now.getTime() - 30 * DAY).toISOString();
  const [{ data: p }, { data: u }, { data: asks }, { data: redos }, { data: ratings }, { data: subs }] = await Promise.all([
    admin.from('profiles').select('first_name, phone, sms_opt_out, sms_preference, referral_code, language').eq('user_id', userId).maybeSingle(),
    admin.auth.admin.getUserById(userId),
    admin.from('member_asks').select('kind, seq, channels, created_at, status').eq('user_id', userId),
    admin.from('redo_requests').select('created_at, status').eq('user_id', userId).eq('is_test_row', false).order('created_at', { ascending: false }).limit(5),
    admin.from('visit_ratings').select('created_at, rating, stars').eq('user_id', userId).order('created_at', { ascending: false }).limit(5),
    admin.from('subscriptions').select('services, size_tier, size, stripe_status, latest_invoice_attempt_count, status').eq('user_id', userId).eq('status', 'active').eq('is_test', false),
  ]);
  const score = (r: any) => Number(r.rating ?? r.stars ?? NaN);
  const low = (ratings ?? []).find((r: any) => score(r) <= 3);
  const sentOn = (ch: PromoChannel) => (asks ?? []).filter((a: any) => (a.channels ?? []).includes(ch)).map((a: any) => a.created_at);
  const sub = (subs ?? [])[0] ?? null;
  return {
    profile: p, email: u?.user?.email ?? null, asks: asks ?? [], sub,
    services: Array.from(new Set((subs ?? []).flatMap((s: any) => (s.services ?? []).map((x: string) => norm(String(x)))))) as string[],
    openRedo: (redos ?? []).some((r: any) => ['open', 'scheduled'].includes(r.status)),
    lastRedoAt: (redos ?? [])[0]?.created_at ?? null,
    lastLowRatingAt: low?.created_at && low.created_at >= since ? low.created_at : null,
    latestRating: ratings?.[0] ? score(ratings[0]) : null,
    paymentFailing: !!sub && (['past_due', 'unpaid', 'incomplete'].includes(String(sub.stripe_status)) || (sub.latest_invoice_attempt_count ?? 0) > 1),
    sentOn,
  };
}

function govern(ctx: any, ch: PromoChannel, now: Date, kind?: string) {
  // A review request is offered regardless of rating (owner rule + Google policy: no review gating);
  // frequency caps, redo and payment holds still apply.
  return promoAllowed({ now, channel: ch, sentAt: ctx.sentOn(ch), lastRedoAt: ctx.lastRedoAt, lastLowRatingAt: kind === 'review' ? null : ctx.lastLowRatingAt, paymentFailing: ctx.paymentFailing });
}

function copy(kind: GrowthAsk | 'addon', es: boolean, first: string, link: string, extra: Record<string, string> = {}) {
  const hi = first ? `${first}, ` : '';
  if (kind === 'referral') return es
    ? `Tidy: ${hi}¿conoces a un vecino que lo disfrutaría? Regala $50. Recibe $50, más $10 cada mes que se queden. Tu enlace: ${link}`
    : `Tidy: ${hi}know a neighbor who'd like this? Give $50. Get $50, plus $10 every month they stay. Your link: ${link}`;
  if (kind === 'review') return es
    ? `Tidy: ${hi}gracias por ser miembro fundador. ¿Nos dejas una reseña en Google? ${link}\nY si te gusta, recomiéndanos en Nextdoor: ${NEXTDOOR_URL}`
    : `Tidy: ${hi}thanks for being a founding member. Would you leave us a Google review? ${link}\nAnd if you like us, recommend us on Nextdoor: ${NEXTDOOR_URL}`;
  if (kind === 'bundle') return es
    ? `Tidy: ${hi}¿agregamos ${extra.svc}? Tu precio: $${extra.price}/mes. Con 2 servicios recibes un extra premium gratis cada mes. Agrégalo: ${link}`
    : `Tidy: ${hi}add ${extra.svc}? Your price: $${extra.price}/month. With 2 services you get a free premium add-on every month. Add it: ${link}`;
  return es
    ? `Tidy: ${hi}tu visita es mañana. ¿Agregamos ${extra.addon} ($${extra.price})? Toca para agregarlo: ${link}`
    : `Tidy: ${hi}your visit is tomorrow. Add ${extra.addon} ($${extra.price})? Tap to add: ${link}`;
}

type Decision = { user_id: string; kind: string; seq: number; sms?: string; email?: string; skipped?: string };

async function send(admin: any, ctx: any, d: { user_id: string; kind: GrowthAsk | 'addon'; seq: number; visit_id: string | null; release: Date; extra?: Record<string, string>; link: (askId: string) => string; emailToo?: boolean; subject?: [string, string] }, now: Date, dryRun: boolean): Promise<Decision> {
  const out: Decision = { user_id: d.user_id, kind: d.kind, seq: d.seq };
  if (d.kind === 'referral') return { ...out, skipped: 'retired: third-visit lifecycle referral owns the ask' };
  if (ctx.asks.some((a: any) => a.kind === d.kind && a.seq === d.seq)) return { ...out, skipped: 'already_asked' };
  if (d.emailToo && await journeySpacingHolds(admin, d.user_id, now)) return { ...out, skipped: 'marketing_spacing' };
  const es = String(ctx.profile?.language ?? '').trim() === 'es';
  const first = (ctx.profile?.first_name ?? '').trim();
  const phone = ctx.profile && !ctx.profile.sms_opt_out && preferenceAllows(ctx.profile.sms_preference, 'addon_attach').allow ? toE164(ctx.profile.phone) : null;
  const smsGov = phone ? govern(ctx, 'sms', now, d.kind) : { ok: false, reason: 'no_phone_or_opted_out' } as const;
  const emailGov = d.emailToo && ctx.email ? govern(ctx, 'email', now, d.kind) : { ok: false, reason: 'no_email_step' } as const;
  out.sms = smsGov.ok ? 'allowed' : (smsGov as any).reason;
  out.email = emailGov.ok ? 'allowed' : (emailGov as any).reason;
  if (dryRun) return out;
  if (!smsGov.ok && !emailGov.ok) {
    // Record the skip so it is never retried later (once per member).
    await admin.from('member_asks').insert({ user_id: d.user_id, kind: d.kind, seq: d.seq, visit_id: d.visit_id, release_after: d.release.toISOString(), status: 'skipped', skip_reason: `${out.sms}/${out.email}` }).then(() => null, () => null);
    return { ...out, skipped: `${out.sms}/${out.email}` };
  }
  const { data: ask, error } = await admin.from('member_asks').insert({ user_id: d.user_id, kind: d.kind, seq: d.seq, visit_id: d.visit_id, release_after: d.release.toISOString(), status: 'queued' }).select('id').single();
  if (error) return { ...out, skipped: (error as any).code === '23505' ? 'already_asked' : error.message };
  const link = d.link(ask.id);
  const channels: string[] = [];
  if (smsGov.ok) {
    const r = await queueSms(admin, { to_phone_e164: phone!, body: copy(d.kind, es, first, link, d.extra), idempotency_key: `growth:${ask.id}`, template_name: `${d.kind}_ask`, triggered_by: 'growth-asks', expires_at: new Date(d.release.getTime() + 2 * DAY).toISOString() }, `${d.kind}_ask`, d.release);
    if (r.queued) channels.push('sms'); out.sms = r.queued ? 'queued' : r.error;
  }
  if (emailGov.ok) {
    const text = copy(d.kind, es, first, link, d.extra).replace(/^Tidy: /, '');
    const html = tidyEmailShell({ member: true, heading: es ? d.subject![1] : d.subject![0], eyebrow: 'Tidy', bodyHtml: `<p style="margin:0 0 12px;white-space:pre-line">${text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))}</p>${emailButton(link, es ? 'Abrir' : 'Open')}`, artTopic: d.kind === 'addon' ? 'your visit' : d.kind });
    const e = await sendBrevoEmail({ to: ctx.email, marketing: true, subject: es ? d.subject![1] : d.subject![0], htmlContent: html, tags: [`${d.kind}-ask`], label: `growth-${d.kind}`, idempotencyKey: `growth-email:${ask.id}`, scheduledAt: d.release.toISOString() }).catch(() => ({ sent: false }));
    if ((e as any).sent) channels.push('email'); out.email = (e as any).sent ? 'sent' : 'failed';
  }
  await admin.from('member_asks').update({ status: channels.length ? 'sent' : 'skipped', channels }).eq('id', ask.id);
  ctx.asks.push({ kind: d.kind, seq: d.seq, channels, created_at: now.toISOString() });
  return out;
}

export async function runGrowthTick(admin: any, now = new Date(), dryRun = false): Promise<{ decisions: Decision[] }> {
  const decisions: Decision[] = [];
  const recentIso = new Date(now.getTime() - RECENT_DAYS * DAY).toISOString();
  const evening = eveningET(new Date(now.getTime() - 60_000));

  // The visit-4 bundle offer is retired (owner, Dec 31 2026): member expansion makes this ask. Only a literal true brings it back.
  const { data: cfg } = await admin.from('app_settings').select('value').eq('key', 'growth_asks').maybeSingle();
  const bundleOn = bundleOfferEnabled(cfg?.value);

  // ---- Post-visit asks ------------------------------------------------------
  const { data: recent } = await admin.from('jobber_visits').select('id, user_id, completed_at')
    .not('completed_at', 'is', null).gte('completed_at', recentIso).eq('is_test', false).is('deleted_at', null).not('user_id', 'is', null);
  const { data: recentSite } = await admin.from('visits').select('id, user_id, completed_at')
    .not('completed_at', 'is', null).gte('completed_at', recentIso).eq('is_redo', false).eq('is_sample', false);
  const users = new Map<string, { id: string; at: string }>();
  for (const v of [...(recent ?? []), ...(recentSite ?? [])]) {
    const cur = users.get(v.user_id); if (!cur || v.completed_at > cur.at) users.set(v.user_id, { id: v.id, at: v.completed_at });
  }
  for (const [userId, last] of users) {
    const [{ count: jc }, { count: sc }] = await Promise.all([
      admin.from('jobber_visits').select('id', { count: 'exact', head: true }).eq('user_id', userId).not('completed_at', 'is', null).eq('is_test', false).is('deleted_at', null),
      admin.from('visits').select('id', { count: 'exact', head: true }).eq('user_id', userId).not('completed_at', 'is', null).eq('is_redo', false),
    ]);
    const n = (jc ?? 0) > 0 ? jc ?? 0 : sc ?? 0;
    const ctx = await memberContext(admin, userId, now);
    if (!ctx.sub) continue; // members only
    const asks = asksForVisit(n, { serviceCount: ctx.services.length, latestRating: ctx.latestRating, openRedo: ctx.openRedo, bundleOffer: bundleOn, tappedGoogle: n === 2 ? await tappedGoogle(admin, userId) : false });
    for (const kind of asks) {
      if (kind === 'referral') {
        decisions.push(await send(admin, ctx, { user_id: userId, kind, seq: n, visit_id: last.id, release: evening, link: (id) => `${TIDY_SITE}/go/${id}` }, now, dryRun));
      } else if (kind === 'review') {
        decisions.push(await send(admin, ctx, { user_id: userId, kind, seq: 1, visit_id: last.id, release: evening, emailToo: true, subject: ['A quick Google review?', '¿Una reseña rápida en Google?'], link: (id) => `${TIDY_SITE}/go/${id}` }, now, dryRun));
      } else if (kind === 'bundle') {
        const pick = bundlePick(ctx.services, Number(ctx.sub.size_tier ?? ctx.sub.size ?? 1));
        if (!pick) continue;
        const es = String(ctx.profile?.language ?? '').trim() === 'es';
        decisions.push(await send(admin, ctx, { user_id: userId, kind, seq: 1, visit_id: last.id, release: evening, emailToo: true,
          extra: { svc: SVC_NAME[pick.service][es ? 1 : 0], price: String(pick.monthly) },
          subject: ['Add a 2nd service, get a free add-on every month', 'Agrega un 2.º servicio y recibe un extra gratis cada mes'],
          link: () => `${TIDY_SITE}/dashboard/plan?src=bundle_offer&add=${pick.service}` }, now, dryRun));
      }
    }
  }

  // ---- Pre-visit add-on text (visits tomorrow, Eastern) ---------------------
  const tomorrow = ymd(new Date(now.getTime() + DAY));
  const from = new Date(now.getTime() + 6 * 3_600_000).toISOString();
  const to = new Date(now.getTime() + 48 * 3_600_000).toISOString();
  const { data: upcoming } = await admin.from('jobber_visits').select('id, user_id, service_line, start_at, status')
    .gte('start_at', from).lte('start_at', to).eq('is_test', false).is('deleted_at', null).is('completed_at', null).not('user_id', 'is', null);
  const { data: catalog } = await admin.from('addon_catalog').select('addon_key, display_name, display_name_es, price_cents, services, is_active, sort_order').eq('is_active', true);
  const monthSeq = Number(ymd(now).slice(0, 7).replace('-', '')); // e.g. 202612 → one per month
  for (const v of upcoming ?? []) {
    if (ymd(new Date(v.start_at)) !== tomorrow || ['canceled', 'cancelled'].includes(String(v.status))) continue;
    const ctx = await memberContext(admin, v.user_id, now);
    if (!ctx.sub) continue;
    const lastAddon = ctx.asks.filter((a: any) => a.kind === 'addon').map((a: any) => a.created_at).sort().pop() ?? null;
    if (!addonTextAllowed(lastAddon, now)) { decisions.push({ user_id: v.user_id, kind: 'addon', seq: monthSeq, skipped: 'monthly_cap' }); continue; }
    const svc = norm(String(v.service_line ?? ''));
    const a = pickAddon((catalog ?? []) as any[], svc, now);
    if (!a) continue;
    const es = String(ctx.profile?.language ?? '').trim() === 'es';
    decisions.push(await send(admin, ctx, { user_id: v.user_id, kind: 'addon', seq: monthSeq, visit_id: v.id, release: evening,
      extra: { addon: (es ? a.display_name_es : null) ?? a.display_name, price: String(Math.round((a.price_cents ?? 0) / 100)) },
      link: () => `${TIDY_SITE}/dashboard?src=addon_eve&addon=${a.addon_key}` }, now, dryRun));
  }
  return { decisions };
}
