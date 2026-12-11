// After a 4–5 star rating: the Nextdoor recommend ask (screen, one text, one email), only while the
// `nextdoor_referral` switch is live. Returns the member's referral code for the thank-you screen, or null.
// Never for 1–3 stars (those go to the fix flow), never sends for test members, one send per rating.
// deno-lint-ignore-file no-explicit-any
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { queueSms } from '../_shared/sms-window.ts';
import { canText, loadMember, soon } from '../_shared/member-followups.ts';
import { asksRecommend, nextdoorOn, recommendAskEmail, recommendSms } from '../_shared/nextdoor-ask.ts';

export async function recommendAfterRating(admin: any, a: { userId: string; ratingId: string; stars: number }, now = new Date()): Promise<string | null> {
  if (!asksRecommend(a.stars) || !(await nextdoorOn(admin))) return null;
  const { profile, email } = await loadMember(admin, a.userId);
  const code = typeof profile?.referral_code === 'string' && profile.referral_code ? profile.referral_code : null;
  if (!code) return null;
  const { data: contact } = await admin.from('contacts').select('is_test').eq('user_id', a.userId).maybeSingle();
  if (contact?.is_test) return code;
  const lang = String(profile?.language ?? '').trim() === 'es' ? 'es' : 'en';
  const phone = canText(profile);
  if (phone) {
    await queueSms(admin, {
      to_phone_e164: phone, body: recommendSms(lang, code), idempotency_key: `nextdoor-ask:${a.ratingId}`,
      template_name: 'referral_ask', triggered_by: 'submit-visit-rating',
      expires_at: new Date(now.getTime() + 48 * 3_600_000).toISOString(),
    }, 'referral_ask', soon(now, 0));
  }
  if (email) {
    const mail = recommendAskEmail(lang, (profile?.first_name ?? '').trim() || (lang === 'es' ? 'vecino' : 'there'), code);
    await sendBrevoEmail({ to: email, marketing: false, subject: mail.subject, htmlContent: mail.html, tags: ['nextdoor-ask'], label: 'nextdoor-ask', idempotencyKey: `nextdoor-ask-email:${a.ratingId}` });
  }
  return code;
}
