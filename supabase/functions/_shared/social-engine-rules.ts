// Content-engine rules (pure) — tested in src/test/social-engine-rules.test.ts.
/** `scheduled_for: null` is a reserve post: stored unscheduled and placed later by `social_queue_refill()`. */
/** `grass_visible` is set by whoever prepared the image after looking at it; alt text that names grass also counts. */
export type EnginePost = { channel: string; scheduled_for: string | null; template: string; caption: string; alt: string; image_hash: string; image_url: string; grass_visible?: boolean };
export const TEMPLATES = ['quote','stat','checklist','split','tip','faq','pro','map','pricing','testimonial','myth','steps','seasonal','hiring','bts','lifestyle'] as const;
// Owner copy rules: established-company tone. "New Year" is a greeting, not a claim.
const BANNED = /\bnew\b(?!\s+year)|\b(launching|now open|grand opening|just opened|best|cheaper|easy|backup)\b|#1\b/i;
// Car care is not bookable: any caption that names it must say "coming soon" (ES "próximamente").
const CAR_COPY = /\b(car care|car wash\w*|(auto |car |mobile )?detailing|cuidado del (auto|carro)|lavado de (autos?|carros?))\b/i;
const CAR_SOON = /coming soon|pr[oó]ximamente/i;
const PHONE = /\(\d{3}\)\s*\d{3}-\d{4}/g;
const EXPIRED = /\bTIDY50\b|\$50 off|Tidy Laundry/i;
// Facebook caps link posts at 2 a month: Facebook + Instagram captions carry no Tidy link, only this line.
export const META_CTA = { en: 'See your price: link on our page.', es: 'Mira tu precio: enlace en nuestra página.' };
const META_CTA_RE = /link on our page|enlace en nuestra página/i;
const LAWN_COPY = /\b(lawn|grass|curb appeal|mow\w*|edging|grama)\b/i;
const GRASS_ALT = /\b(lawn|grass|turf|yard|grama)\b/i;

/** Posts a person must look at before they publish: lawn copy needs a photo where grass is clearly visible. */
export function reviewFlags(posts: EnginePost[]): string[] {
  return posts.filter(p => LAWN_COPY.test(p.caption) && p.grass_visible !== true && !GRASS_ALT.test(p.alt ?? ''))
    .map(p => `${p.channel} ${p.scheduled_for?.slice(0, 10) ?? 'reserve'}: lawn copy needs a photo with visible grass`);
}

/** Returns every rule violation in a batch, checked against hashes already used. */
export function validateBatch(posts: EnginePost[], usedHashes: Set<string>): string[] {
  const errs: string[] = []; const seen = new Set(usedHashes);
  for (const p of posts) {
    const id = `${p.channel} ${p.scheduled_for?.slice(0, 10) ?? 'reserve'}`;
    if (!/^https:\/\/jointidy\.co\/__l5e\/assets-v1\/[a-f0-9-]+\/[a-zA-Z0-9._-]+$/.test(p.image_url)) errs.push(`${id}: image required`);
    if (seen.has(p.image_hash)) errs.push(`${id}: image already used`); seen.add(p.image_hash);
    if (!(TEMPLATES as readonly string[]).includes(p.template)) errs.push(`${id}: unknown template`);
    if (BANNED.test(p.caption)) errs.push(`${id}: banned word`);
    if (EXPIRED.test(p.caption)) errs.push(`${id}: expired promo`);
    if (CAR_COPY.test(p.caption) && !CAR_SOON.test(p.caption)) errs.push(`${id}: car care must say "coming soon" or "próximamente"`);
    if ((p.caption.match(PHONE) ?? []).some(n => n.replace(/\s+/g, ' ') !== '(786) 829-1141')) errs.push(`${id}: only (786) 829-1141 may appear`);
    if (p.channel === 'meta_combined') {
      if (/jointidy\.co/i.test(p.caption)) errs.push(`${id}: Facebook + Instagram captions cannot contain a jointidy.co link`);
      else if (!META_CTA_RE.test(p.caption)) errs.push(`${id}: CTA must say "${META_CTA.en}"`);
    } else if (!/jointidy\.co\/(founding|apply)/.test(p.caption)) errs.push(`${id}: CTA must link to /founding or /apply`);
    const tags = (p.caption.match(/#\w+/g) ?? []).length; if (tags < 3 || tags > 6) errs.push(`${id}: needs 3–6 hashtags`);
    if (!p.alt?.trim()) errs.push(`${id}: alt text required`);
  }
  for (const ch of new Set(posts.map(p => p.channel))) {
    const list = posts.filter(p => p.channel === ch && p.scheduled_for).sort((a, b) => a.scheduled_for!.localeCompare(b.scheduled_for!)) as (EnginePost & { scheduled_for: string })[];
    list.forEach((p, i) => {
      if (i && list[i - 1].template === p.template && Date.parse(p.scheduled_for) - Date.parse(list[i - 1].scheduled_for) <= 36 * 3600000) errs.push(`${ch} ${p.scheduled_for.slice(0, 10)}: same template twice in a row`);
      const t = Date.parse(p.scheduled_for);
      const week = list.filter(q => q.template === p.template && Date.parse(q.scheduled_for) <= t && Date.parse(q.scheduled_for) > t - 7 * 86400000).length;
      if (week > 2) errs.push(`${ch} ${p.scheduled_for.slice(0, 10)}: template used more than twice in a week`);
    });
  }
  return errs;
}
