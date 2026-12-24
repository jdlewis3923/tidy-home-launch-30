// After a 4–5 star rating: the Nextdoor recommend ask (screen, one text, one email), only while the
// `recommend_ask` switch is live. Returns the member's referral code for the thank-you screen, or null.
// Never for 1–3 stars (those go to the fix flow), never sends for test members, one send per rating.
// deno-lint-ignore-file no-explicit-any
import { asksRecommend, recommendOn, recommendAskEmail, recommendSms } from '../_shared/nextdoor-ask.ts';

/** Senders are passed in so the gate can be tested without a mail or text provider. */
export type RecommendDeps = {
  loadMember: (admin: any, userId: string) => Promise<{ profile: any; email: string | null }>;
  canText: (profile: any) => string | null;
  /** Next moment texting is allowed (now, when the window is open). */
  soon: (from: Date, hours: number) => Date;
  queueSms: (admin: any, row: any, reason: string, releaseAfter: Date) => Promise<unknown>;
  sendEmail: (m: any) => Promise<unknown>;
};

export async function recommendAfterRating(admin: any, a: { userId: string; ratingId: string; stars: number }, d: RecommendDeps, now = new Date()): Promise<string | null> {
  if (!asksRecommend(a.stars) || !(await recommendOn(admin))) return null;
  // Owner rule (Dec 24 2026): Nextdoor sharing is introduced from the second completed visit, and only once per member;
  // the first visit gets the referral text from growth-asks only.
  const [{ count: jv }, { count: sv }, { count: asked }] = await Promise.all([
    admin.from('jobber_visits').select('id', { count: 'exact', head: true }).eq('user_id', a.userId).eq('status', 'complete').is('deleted_at', null),
    admin.from('visits').select('id', { count: 'exact', head: true }).eq('user_id', a.userId).eq('status', 'complete').eq('is_sample', false),
    admin.from('integration_logs').select('id', { count: 'exact', head: true }).eq('source', 'internal').eq('event', 'nextdoor_ask_sent').eq('detail->>user_id', a.userId),
  ]);
  if (Math.max(jv ?? 0, sv ?? 0) < 2 || (asked ?? 0) > 0) return null;
  const { profile, email } = await d.loadMember(admin, a.userId);
  const code = typeof profile?.referral_code === 'string' && profile.referral_code ? profile.referral_code : null;
  if (!code) return null;
  // Test members see the screen but are never texted or emailed.
  const { data: contact } = await admin.from('contacts').select('is_test').eq('user_id', a.userId).maybeSingle();
  const { data: testSub } = await admin.from('subscriptions').select('id').eq('user_id', a.userId).eq('is_test', true).limit(1).maybeSingle();
  if (contact?.is_test || testSub) return code;
  const lang = String(profile?.language ?? '').trim() === 'es' ? 'es' : 'en';
  const phone = d.canText(profile);
  if (phone) {
    await d.queueSms(admin, {
      to_phone_e164: phone, body: recommendSms(lang, code), idempotency_key: `nextdoor-ask:${a.ratingId}`,
      template_name: 'referral_ask', triggered_by: 'submit-visit-rating',
      expires_at: new Date(now.getTime() + 48 * 3_600_000).toISOString(),
    }, 'referral_ask', d.soon(now, 0));
  }
  if (email) {
    const mail = recommendAskEmail(lang, (profile?.first_name ?? '').trim() || (lang === 'es' ? 'vecino' : 'there'), code);
    await d.sendEmail({ to: email, marketing: false, subject: mail.subject, htmlContent: mail.html, tags: ['nextdoor-ask'], label: 'nextdoor-ask', idempotencyKey: `nextdoor-ask-email:${a.ratingId}` });
  }
  await admin.from('integration_logs').insert({ source: 'internal', event: 'nextdoor_ask_sent', status: 'success', detail: { user_id: a.userId, rating_id: a.ratingId } }).then(() => {}, () => {});
  return code;
}
