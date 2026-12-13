// Twice-daily conversion posts (owner directive, 13 Dec 2026): rules (pure) — tested in src/test/social-conversion-rules.test.ts;
// enforced by social-conversion-seed before any draft is stored. These posts are always drafts until the owner approves them.
import { LAWN_COPY, PHONE } from './social-engine-rules.ts';

export type ConvChannel = 'meta_combined' | 'linkedin' | 'nextdoor' | 'google_business';
export type ConvPost = {
  id: string; channel: ConvChannel; date: string; slot: 'am' | 'pm'; time: string; lang: 'en' | 'es'; angle: string; caption: string;
  image_url: string; image_hash: string; alt: string; photo: string; /** Words printed on the image, if any. */ slideText?: string;
  /** Set by whoever chose the photo after looking at it. */ grass?: boolean; people?: boolean; cta?: { type: string; url: string };
};
export const CONV_CHANNELS: ConvChannel[] = ['meta_combined', 'linkedin', 'nextdoor', 'google_business'];
/** src tag per channel; Instagram captions cannot carry a link, so the shared Facebook + Instagram caption is tagged for Facebook. */
export const CONV_SRC: Record<ConvChannel, string> = { meta_combined: 'fb', linkedin: 'li', nextdoor: 'nd', google_business: 'gbp' };
export const convLink = (channel: ConvChannel, slot: 'am' | 'pm') => `jointidy.co/founding?src=${CONV_SRC[channel]}-${slot}`;
export const CONV_CTA = { en: 'Reserve your founding spot — no card needed:', es: 'Reserva tu lugar de fundador — sin tarjeta:' };
export const CONV_GOOGLE_BUTTONS = ['BOOK', 'LEARN_MORE'];
/** Slot times (ET), staggered so no two channels are due in the same minute. */
export const CONV_SLOTS: Record<ConvChannel, { am: string; pm: string }> = {
  linkedin: { am: '11:20', pm: '18:20' }, meta_combined: { am: '11:35', pm: '18:35' }, nextdoor: { am: '11:50', pm: '18:50' }, google_business: { am: '12:05', pm: '19:05' },
};
const BANNED = /\bnew\b(?!\s+year)|\b(launching|best|easy|easier|easiest|cheaper|cheapest|vetted|employees?|staff|coming soon|backup)\b|#1\b/i;
const BANNED_ES = /\b(usted(es)?|c[eé]sped|jard[ií]n(es)?|pr[oó]ximamente|emplead[oa]s?|m[aá]s barat[oa]|f[aá]cil(es)?|verificad[oa]s?)\b/i;
const EXACT_DAY = /\b(January|Jan\.?|enero)\s+\d{1,2}(?!\d)|\b\d{1,2}\s+de\s+enero\b/i;
const START_DAY = /\b(January|Jan\.?) 11(?!\d)|\b11 de enero\b/gi;
const CAR_BOOKING = /\b(book|reserve|schedule)\b[^.\n]{0,24}\b(car care|car wash|detail\w*)\b|\b(reserva|agenda)\b[^.\n]{0,24}\b(auto|carro)\b/i;
const LOGO_WORDS = /jointidy|tidy\s*®|home concierge/i;
const TOKEN = /\{[A-Z_]+\}/;
const STORED = /^https:\/\/jointidy\.co\/__l5e\/assets-v1\/[a-f0-9-]+\/[a-zA-Z0-9._-]+\.jpe?g$/;
const tags = (c: string) => c.match(/#[\p{L}\d_]+/gu) ?? [];
/** "Tidy Pro" (ES "Pro de Tidy") on first mention; a bare "Pro" may only follow it. */
export function proNamedFirst(text: string): boolean {
  const first = /\bPros?\b/.exec(text); if (!first) return true;
  const before = text.slice(Math.max(0, first.index - 5), first.index), after = text.slice(first.index + first[0].length, first.index + first[0].length + 8);
  return /Tidy $/.test(before) || /^ de Tidy/.test(after);
}

/** Every rule violation in a batch. An empty list means the batch may be stored, as drafts. */
export function validateConversion(posts: ConvPost[], usedImages: ReadonlySet<string> = new Set()): string[] {
  const errs: string[] = []; const seen = { caption: new Set<string>(), hash: new Set<string>(), url: new Set<string>(), photo: new Set<string>(), slot: new Set<string>() };
  for (const p of posts) {
    const id = `${p.id} ${p.date} ${p.slot}`; const all = `${p.caption}\n${p.slideText ?? ''}`; const link = convLink(p.channel, p.slot);
    if (!CONV_CHANNELS.includes(p.channel)) { errs.push(`${id}: unknown channel`); continue; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date) || p.time !== CONV_SLOTS[p.channel][p.slot]) errs.push(`${id}: not on the channel's slot time`);
    if (TOKEN.test(all)) errs.push(`${id}: unfilled placeholder`);
    if (BANNED.test(all) || (p.lang === 'es' && BANNED_ES.test(all))) errs.push(`${id}: banned word`);
    if (EXACT_DAY.test(all.replace(START_DAY, ''))) errs.push(`${id}: only January 11 may be named`);
    if (CAR_BOOKING.test(all)) errs.push(`${id}: car care cannot be offered for booking`);
    if (!proNamedFirst(p.caption)) errs.push(`${id}: first mention must be "Tidy Pro"`);
    if ((all.match(PHONE) ?? []).some(n => n.replace(/\s+/g, ' ') !== '(786) 829-1141')) errs.push(`${id}: only (786) 829-1141 may appear`);
    if (!p.caption.includes(CONV_CTA[p.lang])) errs.push(`${id}: missing the reserve call to action`);
    const links = p.caption.match(/jointidy\.co\S*/g) ?? [];
    if (p.channel === 'google_business') {
      if (links.length) errs.push(`${id}: Google posts carry the link on the button`);
      if (!p.cta || !CONV_GOOGLE_BUTTONS.includes(p.cta.type) || p.cta.url !== `https://${link}`) errs.push(`${id}: Google button must be Book or Learn more to ${link}`);
      if (p.caption.length >= 750) errs.push(`${id}: Google posts must be under 750 characters`);
    } else if (links.length !== 1 || links[0] !== link) errs.push(`${id}: exactly one link, ${link}`);
    const t = tags(p.caption);
    if (p.channel === 'meta_combined') {
      if (t.length < 3 || t.length > 5) errs.push(`${id}: needs 3–5 hashtags`);
      if (p.people !== true) errs.push(`${id}: Instagram images show real people`);
      if (LOGO_WORDS.test(p.slideText ?? '')) errs.push(`${id}: no logo or wordmark on Instagram/Facebook images`);
    } else if (p.channel === 'linkedin') { if (t.length > 3) errs.push(`${id}: at most 3 hashtags`); }
    else if (t.length) errs.push(`${id}: no hashtags here`);
    if (new Set(t.map(x => x.toLowerCase())).size !== t.length) errs.push(`${id}: duplicated hashtag`);
    if (LAWN_COPY.test(all) && p.grass !== true) errs.push(`${id}: lawn copy needs a photo with visible grass`);
    if (!STORED.test(p.image_url) || !/^[a-f0-9]{64}$/.test(p.image_hash) || !p.alt?.trim() || !/^\d+$/.test(p.photo)) errs.push(`${id}: needs a stored image, its fingerprint, alt text and its photo source`);
    if (usedImages.has(p.image_hash)) errs.push(`${id}: image already used on the calendar`);
    for (const [k, v] of [['caption', `${p.channel}|${p.caption}`], ['hash', p.image_hash], ['url', p.image_url], ['photo', p.photo], ['slot', `${p.channel}|${p.date}|${p.slot}`]] as const) {
      if (seen[k].has(v)) errs.push(`${id}: repeated ${k === 'slot' ? 'slot' : k === 'caption' ? 'caption' : 'image'}`); seen[k].add(v);
    }
  }
  return [...new Set(errs)];
}
