// Google Business Profile post body and slot labels (pure) — tested in src/test/social-slots.test.ts; sent only by social-launch-publisher.
export const CHANNEL_NAMES: Record<string, string> = { meta_combined: 'Facebook + Instagram', facebook: 'Facebook', instagram: 'Instagram', linkedin: 'LinkedIn', nextdoor: 'Nextdoor', google_business: 'Google Business Profile' };
const GBP_BUTTONS = ['LEARN_MORE', 'SIGN_UP', 'BOOK', 'CALL'];
const FOUNDING = /^https:\/\/jointidy\.co\/founding(\?src=[a-z0-9-]+)?$/;
/** The button saved with the post on its "cta:" notes line; only a Tidy founding link is ever sent. */
export function googleButton(notes: string | null | undefined): { actionType: string; url?: string } {
  const m = /^cta: (\S+)(?: (\S+))?$/m.exec(notes ?? '');
  const type = m && GBP_BUTTONS.includes(m[1]) ? m[1] : 'LEARN_MORE';
  if (type === 'CALL') return { actionType: 'CALL' };
  return { actionType: type, url: m?.[2] && FOUNDING.test(m[2]) ? m[2] : 'https://jointidy.co/founding?src=gbp' };
}
export function googleLocalPost(summary: string, imageUrl: string | null, notes: string | null | undefined) {
  if (!summary.trim() || summary.length > 1500) throw new Error('Google post text must be 1 to 1500 characters');
  if (!imageUrl) throw new Error('Google post needs its photo');
  return { languageCode: /[áéíóúñ¿¡]/i.test(summary) ? 'es' : 'en', topicType: 'STANDARD', summary, callToAction: googleButton(notes), media: [{ mediaFormat: 'PHOTO', sourceUrl: imageUrl }] };
}
export function slotLabel(channel: string, iso: string): string {
  const t = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  return `${CHANNEL_NAMES[channel] ?? channel}, ${t} ET`;
}
