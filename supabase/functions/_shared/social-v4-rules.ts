// v4 social content rules (pure) — tested in src/test/social-v4-rules.test.ts; used by scripts/social-v4/seed.ts before any draft is stored.
import { BANNED, CAR_COPY, CAR_SOON, DAILY_LINKS, EXPIRED, GIVEAWAY_RULES, LAWN_COPY, PHONE } from './social-engine-rules.ts';

export type V4Slide = { url: string; alt: string };
export type V4Post = {
  id: string; channel: 'meta_combined' | 'linkedin' | 'nextdoor' | 'google_business'; date: string; time: string; format: string; caption: string;
  pillar?: string; slides?: V4Slide[]; slideText?: string; poll?: { question: string; options: string[]; days: number };
  /** Set by whoever prepared the images after looking at them. */ grass?: boolean; hasPhoto?: boolean; holiday?: boolean;
  /** Nextdoor: the neighborhood addressed. Google: the post's button. */ place?: string; cta?: { type: string; url?: string };
};
export const V4_FORMATS = { meta_combined: ['carousel', 'photo', 'type'], linkedin: ['text', 'document', 'photo', 'poll', 'milestone'], nextdoor: ['photo'], google_business: ['update'] } as const;
/** Hand-posted channels: the app never publishes these; a person posts and marks them posted. */
export const V4_MANUAL = ['nextdoor', 'google_business'] as const;
export const V4_PLACES = ['Pinecrest', 'Kendall', 'Kendall West'] as const;
export const V4_GOOGLE_BUTTONS = ['LEARN_MORE', 'CALL'] as const;
export const V4_PILLARS = ['Operator notes', 'Leadership & management', 'Inspiration', 'Team & hiring', 'Market point of view', 'Milestones'] as const;
/** Formats the app cannot publish by itself: none. Carousels publish to both Meta pages; polls and documents go through the LinkedIn connection. */
export const V4_HAND_POSTED: readonly string[] = [];
/** Needs the LinkedIn connection: a document is held without it, a poll goes out as a text post with its options. */
export const V4_NEEDS_LINKEDIN = ['document', 'poll'] as const;
const TOKEN = /\{[A-Z_]+\}/;
const INVENTED = /testimonial|behind the scenes|orientation|\b\d[\d,.]*\+? (members|homes served|customers|five-star reviews)\b|\b\d+\s?%\s+of\b/i;
const EXACT_DAY = /\b(January|Jan\.?|enero)\s+\d{1,2}(?!\d)|\b\d{1,2}\s+de\s+enero\b/i;
/** Book now (Dec 21 2026): no visit date may be named. Only the founding-rates deadline sentence may carry January 10. */
const START_DAY = /\bFounding (rates|pricing) ends? (January|Jan\.?) 10(?!\d)|\btarifas fundadoras terminan el 10 de enero\b/gi;
const SIZE_CLAIM = /\b(valuation|revenue|fastest[- ]growing|market leader|industry[- ]leading)\b/i;
const GIVEAWAY = /giveaway|sorteo/i;
const DRAW_DAY = /\bJan(uary|\.)? 5\b|\b5 de enero\b/gi;
const manual = (p: V4Post) => (V4_MANUAL as readonly string[]).includes(p.channel);
const META_CTA = /link on our page|enlace en nuestra página/gi;
const tags = (c: string) => (c.match(/#[\p{L}\d_]+/gu) ?? []).map(t => t.toLowerCase());
const body = (c: string) => c.split('\n').map(l => l.trim()).filter(l => l && !/^(#[\p{L}\d_]+\s*)+$/u.test(l));
const day = (p: V4Post) => new Date(`${p.date}T12:00:00Z`);
const mondayOf = (p: V4Post) => { const d = day(p); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

/** Every rule violation in a batch of v4 drafts. An empty list means the batch may be stored (as drafts). */
export function validateV4(posts: V4Post[]): string[] {
  const errs: string[] = [];
  for (const p of posts) {
    const id = `${p.id} ${p.date}`; const all = `${p.caption}\n${p.slideText ?? ''}\n${p.poll ? [p.poll.question, ...p.poll.options].join('\n') : ''}`;
    if (!(V4_FORMATS[p.channel] as readonly string[])?.includes(p.format)) errs.push(`${id}: unknown format`);
    if (TOKEN.test(all)) errs.push(`${id}: unfilled placeholder`);
    if (BANNED.test(all)) errs.push(`${id}: banned word`);
    if (EXPIRED.test(all)) errs.push(`${id}: expired promo`);
    if (INVENTED.test(all)) errs.push(`${id}: reads as invented (testimonial, staged scene or unverifiable number)`);
    if (SIZE_CLAIM.test(all)) errs.push(`${id}: size or ranking claim`);
    // The giveaway draw date is the one exact day allowed, and only on the hand-posted channels with the rules link.
    const give = manual(p) && GIVEAWAY.test(all) || manual(p) && DRAW_DAY.test(all); DRAW_DAY.lastIndex = 0;
    const dated = all.replace(START_DAY, '');
    if (EXACT_DAY.test(give ? dated.replace(DRAW_DAY, '') : dated)) errs.push(`${id}: exact January date`);
    if (give && !p.caption.includes(GIVEAWAY_RULES)) errs.push(`${id}: giveaway posts must link the rules`);
    if (give && p.date > '2027-01-04') errs.push(`${id}: giveaway posts end Jan 4`);
    if (CAR_COPY.test(all) && CAR_SOON.test(all)) errs.push(`${id}: car care is live: never "coming soon" or "próximamente"`);
    if ((all.match(PHONE) ?? []).some(n => n.replace(/\s+/g, ' ') !== '(786) 829-1141')) errs.push(`${id}: only (786) 829-1141 may appear`);
    const t = tags(p.caption); if (new Set(t).size !== t.length) errs.push(`${id}: duplicated hashtag`);
    const lines = body(p.caption);
    const needsImage = p.format !== 'text' && p.format !== 'poll';
    if (needsImage && !p.slides?.length) errs.push(`${id}: image required`);
    if (p.slides?.some(s => !s.alt?.trim() || !/^https:\/\/jointidy\.co\/__l5e\/assets-v1\/[a-f0-9-]+\/[a-zA-Z0-9._-]+$/.test(s.url))) errs.push(`${id}: every slide needs a stored image and alt text`);
    if (p.hasPhoto && LAWN_COPY.test(all) && p.grass !== true) errs.push(`${id}: lawn copy needs a photo with visible grass`);
    if (p.channel === 'meta_combined') {
      if (/jointidy\.co/i.test(p.caption)) errs.push(`${id}: Facebook + Instagram captions cannot contain a jointidy.co link`);
      const cta = (p.caption.match(META_CTA) ?? []).length;
      if (!p.holiday && cta !== 1) errs.push(`${id}: exactly one call to action`);
      if (lines.length < (p.holiday ? 2 : 4)) errs.push(`${id}: caption needs a hook, substance and a call to action`);
      if (/^link in bio\.?$/i.test(lines.join(' '))) errs.push(`${id}: caption is only "Link in bio."`);
      if (t.length < 3 || t.length > 5) errs.push(`${id}: needs 3–5 hashtags`);
      if (p.format === 'carousel' && ((p.slides?.length ?? 0) < 4 || (p.slides?.length ?? 0) > 7)) errs.push(`${id}: carousels are 4–7 slides`);
      if (p.format !== 'carousel' && p.slides?.length !== 1) errs.push(`${id}: one image`);
      if (/jointidy|tidy\s*®|home concierge/i.test(p.slideText ?? '')) errs.push(`${id}: no logo or wordmark on Instagram/Facebook images`);
    } else if (p.channel === 'nextdoor') {
      if (t.length) errs.push(`${id}: no hashtags on Nextdoor`);
      if (p.slides?.length !== 1) errs.push(`${id}: one image`);
      if (!(V4_PLACES as readonly string[]).includes(p.place ?? '') || !p.caption.includes(p.place ?? '\u0000')) errs.push(`${id}: name the neighborhood it speaks to`);
      if (!/[?]/.test(p.caption.replace(DAILY_LINKS.nextdoor, ''))) errs.push(`${id}: Nextdoor posts end on a light question`);
      if (!p.holiday && !p.caption.trimEnd().endsWith(DAILY_LINKS.nextdoor)) errs.push(`${id}: Nextdoor posts close with ${DAILY_LINKS.nextdoor}`);
      if (/\b(reserve now|sign up today|don't miss|act now|limited time|hurry)\b|!/i.test(p.caption)) errs.push(`${id}: no hard sell on Nextdoor`);
    } else if (p.channel === 'google_business') {
      if (t.length) errs.push(`${id}: no hashtags on Google`);
      if (p.slides?.length !== 1) errs.push(`${id}: one image`);
      if (p.caption.length >= 750) errs.push(`${id}: Google posts must be under 750 characters`);
      if (!(V4_GOOGLE_BUTTONS as readonly string[]).includes(p.cta?.type ?? '')) errs.push(`${id}: Google posts need a Learn more or Call button`);
      if (p.cta?.type === 'LEARN_MORE' && p.cta.url !== DAILY_LINKS.google_business) errs.push(`${id}: Learn more goes to ${DAILY_LINKS.google_business}`);
      if (p.cta?.type === 'CALL' && !p.caption.includes('(786) 829-1141')) errs.push(`${id}: a Call post shows (786) 829-1141`);
    } else {
      if ([0, 6].includes(day(p).getUTCDay())) errs.push(`${id}: LinkedIn posts on weekdays only`);
      if (t.length > 3) errs.push(`${id}: at most 3 hashtags`);
      if (!(V4_PILLARS as readonly string[]).includes(p.pillar ?? '')) errs.push(`${id}: unknown pillar`);
      if (p.format === 'document' && ((p.slides?.length ?? 0) < 3 || (p.slides?.length ?? 0) > 6)) errs.push(`${id}: documents are 3–6 slides`);
      if (p.format === 'poll' && (!p.poll || p.poll.options.length < 2 || p.poll.options.length > 4 || p.poll.options.some(o => o.length > 30))) errs.push(`${id}: polls need 2–4 options of at most 30 characters`);
      if (p.format === 'milestone') errs.push(`${id}: milestone posts are added by hand with the real event`);
    }
  }
  for (const ch of ['meta_combined', 'linkedin'] as const) {
    const list = posts.filter(p => p.channel === ch).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
    list.forEach((p, i) => {
      const prev = list[i - 1]; if (!prev) return;
      if (prev.date === p.date) errs.push(`${p.id} ${p.date}: two posts on one day`);
      if (prev.time === p.time) errs.push(`${p.id} ${p.date}: same posting minute as the day before`);
      if (ch === 'meta_combined' && prev.format === p.format) errs.push(`${p.id} ${p.date}: same format twice in a row`);
      if (ch === 'linkedin' && prev.pillar === p.pillar) errs.push(`${p.id} ${p.date}: same pillar twice in a row`);
    });
    const weeks = new Map<string, number>(); list.forEach(p => weeks.set(mondayOf(p), (weeks.get(mondayOf(p)) ?? 0) + 1));
    for (const [w, n] of weeks) if (n > (ch === 'linkedin' ? 5 : 6)) errs.push(`${ch} week of ${w}: ${n} posts`);
    if (ch === 'meta_combined' && list.filter(p => p.format === 'type').length > Math.ceil(list.length / 6)) errs.push('meta_combined: at most 2 text-only tiles in 12 posts');
    if (ch === 'linkedin') {
      list.forEach((_, i) => { if (i + 5 <= list.length && list.slice(i, i + 5).filter(p => /jointidy\.co/i.test(p.caption)).length > 1) errs.push(`linkedin from ${list[i].date}: more than one link in five posts`); });
      if (list.some(p => /more at jointidy\.co\/founding/i.test(p.caption))) errs.push('linkedin: "More at jointidy.co/founding" sign-off');
    }
  }
  for (const ch of V4_MANUAL) {
    const list = posts.filter(p => p.channel === ch).sort((a, b) => a.date.localeCompare(b.date));
    list.forEach((p, i) => {
      const prev = list[i - 1]; if (!prev) return;
      const gap = Math.round((day(p).getTime() - day(prev).getTime()) / 86400000);
      if (ch === 'nextdoor' && gap < 2) errs.push(`${p.id} ${p.date}: Nextdoor posts at most every 2 days`);
      if (ch === 'nextdoor' && prev.place === p.place) errs.push(`${p.id} ${p.date}: same neighborhood twice in a row`);
      if (gap < 1) errs.push(`${p.id} ${p.date}: two posts on one day`);
    });
    if (ch === 'google_business') { const weeks = new Map<string, number>(); list.forEach(p => weeks.set(mondayOf(p), (weeks.get(mondayOf(p)) ?? 0) + 1)); for (const [w, n] of weeks) if (n > 2) errs.push(`google_business week of ${w}: ${n} posts`); }
  }
  return [...new Set(errs)];
}
/** Share of each format in a batch, for the owner's summary. */
export function formatMix(posts: V4Post[]): Record<string, number> {
  const out: Record<string, number> = {}; posts.forEach(p => { out[p.format] = (out[p.format] ?? 0) + 1; }); return out;
}
