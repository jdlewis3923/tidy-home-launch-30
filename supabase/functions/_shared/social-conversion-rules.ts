// Curated twice-daily posts (owner plan, 13 Dec 2026): rules (pure) — tested in src/test/social-conversion-rules.test.ts;
// enforced by social-conversion-seed before any draft is stored. These posts are always drafts until the owner approves them.
import { PHONE } from './social-engine-rules.ts';

export type ConvChannel = 'nextdoor' | 'instagram' | 'facebook' | 'linkedin' | 'google_business';
/** How a post looks. No two posts in a row on a channel may share one. */
export type ConvLayout = 'people' | 'result' | 'quote' | 'headline' | 'carousel' | 'text';
export type ConvImage = { url: string; hash: string; alt: string; /** Source page of the real photograph. */ photo: string; /** Set by whoever chose the photo after looking at it. */ people: boolean; /** Words printed on the image, if any. */ text?: string };
export type ConvPost = {
  id: string; channel: ConvChannel; date: string; slot: 'am' | 'pm'; time: string; lang: 'en' | 'es'; angle: string; layout: ConvLayout; caption: string;
  images: ConvImage[]; cta?: { type: string; url: string };
};
export const CONV_CHANNELS: ConvChannel[] = ['nextdoor', 'instagram', 'facebook', 'linkedin', 'google_business'];
export const CONV_SRC: Record<ConvChannel, string> = { nextdoor: 'nd', instagram: 'ig', facebook: 'fb', linkedin: 'li', google_business: 'gbp' };
export const convLink = (channel: ConvChannel, slot: 'am' | 'pm') => `jointidy.co/founding?src=${CONV_SRC[channel]}-${slot}`;
export const CONV_GOOGLE_BUTTONS = ['BOOK', 'LEARN_MORE'];
/** Slot times (ET), staggered so no two channels are due in the same minute. */
export const CONV_SLOTS: Record<ConvChannel, { am: string; pm: string }> = {
  linkedin: { am: '11:20', pm: '18:20' }, facebook: { am: '11:30', pm: '18:30' }, instagram: { am: '11:45', pm: '18:45' }, nextdoor: { am: '11:55', pm: '18:55' }, google_business: { am: '12:05', pm: '19:05' },
};
const BANNED = /\bnew\b(?!\s+year)|\b(launching|best|easy|easier|easiest|cheaper|cheapest|vetted|employees?|staff|coming soon|backup)\b|#1\b/i;
const BANNED_ES = /\b(usted(es)?|c[eé]sped|jard[ií]n(es)?|pr[oó]ximamente|emplead[oa]s?|m[aá]s barat[oa]|f[aá]cil(es)?|verificad[oa]s?)\b/i;
const EXACT_DAY = /\b(January|Jan\.?|enero)\s+\d{1,2}(?!\d)|\b\d{1,2}\s+de\s+enero\b/i;
const START_DAY = /\bFounding (rates|pricing) ends? (January|Jan\.?) 10(?!\d)|\btarifas fundadoras terminan el 10 de enero\b/gi;
const CAR_BOOKING = /\b(book|reserve|schedule)\b[^.\n]{0,24}\b(car care|car wash|detail\w*)\b|\b(reserva|agenda)\b[^.\n]{0,24}\b(auto|carro)\b/i;
const LOGO_WORDS = /jointidy|tidy\s*®|home concierge/i;
const TOKEN = /\{[A-Z_]+\}/;
const AREA = /Pinecrest|Kendall/;
const STORED = /^https:\/\/jointidy\.co\/__l5e\/assets-v1\/[a-f0-9-]+\/[a-zA-Z0-9._-]+\.jpe?g$/;
const SOURCE = /^https:\/\/(www\.pexels\.com\/photo\/|unsplash\.com\/photos\/)[\w-]+\/?$/;
const tags = (c: string) => c.match(/#[\p{L}\d_]+/gu) ?? [];
/** "Tidy Pro" (ES "Pro de Tidy") on first mention; a bare "Pro" may only follow it. */
export function proNamedFirst(text: string): boolean {
  const first = /\bPros?\b/.exec(text); if (!first) return true;
  const before = text.slice(Math.max(0, first.index - 5), first.index), after = text.slice(first.index + first[0].length, first.index + first[0].length + 17);
  return /Tidy $/.test(before) || /^ (habitual )?de Tidy/.test(after);
}

/**
 * Every rule violation in a batch. An empty list means the batch may be stored, as drafts.
 * `before` is the layout of the post already on the calendar just ahead of the batch on a channel, when known.
 */
export function validateConversion(posts: ConvPost[], usedImages: ReadonlySet<string> = new Set(), before: Partial<Record<ConvChannel, string>> = {}): string[] {
  const errs: string[] = []; const seen = { caption: new Set<string>(), hash: new Set<string>(), photo: new Set<string>(), slot: new Set<string>(), angle: new Set<string>() };
  const ordered = [...posts].sort((a, b) => `${a.date}${a.slot}`.localeCompare(`${b.date}${b.slot}`)); const last: Record<string, string | undefined> = { ...before };
  for (const p of ordered) {
    const id = `${p.id} ${p.date} ${p.slot}`; const printed = (p.images ?? []).map(i => i.text ?? '').join('\n'); const all = `${p.caption}\n${printed}`;
    if (!CONV_CHANNELS.includes(p.channel)) { errs.push(`${id}: unknown channel`); continue; }
    const link = convLink(p.channel, p.slot); const links = p.caption.match(/jointidy\.co\S*/g) ?? []; const t = tags(p.caption);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date) || p.time !== CONV_SLOTS[p.channel][p.slot]) errs.push(`${id}: not on the channel's slot time`);
    if (TOKEN.test(all)) errs.push(`${id}: unfilled placeholder`);
    if (BANNED.test(p.caption) || (p.lang === 'es' && BANNED_ES.test(all))) errs.push(`${id}: banned word`);
    if (EXACT_DAY.test(all.replace(START_DAY, ''))) errs.push(`${id}: no date may be named`);
    if (CAR_BOOKING.test(all)) errs.push(`${id}: car care cannot be offered for booking`);
    if (!proNamedFirst(p.caption)) errs.push(`${id}: first mention must be "Tidy Pro"`);
    if ((all.match(PHONE) ?? []).some(n => n.replace(/\s+/g, ' ') !== '(786) 829-1141')) errs.push(`${id}: only (786) 829-1141 may appear`);
    // Each channel carries the reserve link its own way.
    if (p.channel === 'nextdoor') {
      if (links.length !== 1 || !p.caption.trimEnd().endsWith(link)) errs.push(`${id}: Nextdoor posts end with ${link}`);
      if (!AREA.test(p.caption)) errs.push(`${id}: Nextdoor posts name the neighborhood`);
      if (t.length) errs.push(`${id}: no hashtags here`);
    } else if (p.channel === 'instagram') {
      if (links.length !== 1 || links[0] !== 'jointidy.co/founding' || !/link in bio|enlace en la bio/i.test(p.caption)) errs.push(`${id}: Instagram captions say "link in bio" with jointidy.co/founding`);
      if (t.length < 3 || t.length > 5) errs.push(`${id}: needs 3–5 hashtags`);
    } else if (p.channel === 'facebook') {
      if (links.length !== 1 || links[0] !== link) errs.push(`${id}: exactly one link, ${link}`);
      if (t.length > 3) errs.push(`${id}: at most 3 hashtags`);
    } else if (p.channel === 'linkedin') {
      if (links.length > 1 || (links.length === 1 && links[0] !== link)) errs.push(`${id}: at most one link, ${link}`);
      if (t.length > 3) errs.push(`${id}: at most 3 hashtags`);
    } else {
      if (links.length) errs.push(`${id}: Google posts carry the link on the button`);
      if (!p.cta || !CONV_GOOGLE_BUTTONS.includes(p.cta.type) || p.cta.url !== `https://${link}`) errs.push(`${id}: Google button must be Book or Learn more to ${link}`);
      if (p.caption.length >= 750) errs.push(`${id}: Google posts must be under 750 characters`);
      if (!AREA.test(p.caption)) errs.push(`${id}: Google posts name the neighborhood`);
      if (t.length) errs.push(`${id}: no hashtags here`);
    }
    if (new Set(t.map(x => x.toLowerCase())).size !== t.length) errs.push(`${id}: duplicated hashtag`);
    // Layout and images.
    const n = p.images?.length ?? 0;
    if (p.layout === 'text') { if (n || !['nextdoor', 'linkedin'].includes(p.channel)) errs.push(`${id}: text-only posts are for Nextdoor and LinkedIn and carry no image`); }
    else if (p.layout === 'carousel') { if (n < 2 || n > 10 || !['instagram', 'facebook'].includes(p.channel)) errs.push(`${id}: a carousel is 2–10 images on Instagram or Facebook`); }
    else if (n !== 1) errs.push(`${id}: needs exactly one image`);
    if (last[p.channel] === p.layout) errs.push(`${id}: same layout as the previous ${p.channel} post`); last[p.channel] = p.layout;
    if (['instagram', 'facebook'].includes(p.channel) && LOGO_WORDS.test(printed)) errs.push(`${id}: no logo or wordmark on Instagram/Facebook images`);
    for (const i of p.images ?? []) {
      if (!STORED.test(i.url) || !/^[a-f0-9]{64}$/.test(i.hash) || !i.alt?.trim() || !SOURCE.test(i.photo) || typeof i.people !== 'boolean') errs.push(`${id}: every image needs a stored file, its fingerprint, alt text, its photo source and whether it shows people`);
      if (usedImages.has(i.hash)) errs.push(`${id}: image already used on the calendar`);
      for (const [k, v] of [['hash', i.hash], ['photo', i.photo]] as const) { if (seen[k].has(v)) errs.push(`${id}: repeated image`); seen[k].add(v); }
    }
    for (const [k, v, what] of [['caption', `${p.channel}|${p.caption}`, 'repeated caption'], ['slot', `${p.channel}|${p.date}|${p.slot}`, 'repeated slot'], ['angle', `${p.date}|${p.angle}`, 'angle already used that day']] as const) {
      if (seen[k].has(v)) errs.push(`${id}: ${what}`); seen[k].add(v);
    }
  }
  const withImage = posts.filter(p => p.images?.length); const withPeople = withImage.filter(p => p.images.some(i => i.people));
  if (withImage.length && withPeople.length * 2 < withImage.length) errs.push('batch: at least half of the image posts must show real people');
  return [...new Set(errs)];
}
