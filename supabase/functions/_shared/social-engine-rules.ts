// Content-engine rules (pure) — tested in src/test/social-engine-rules.test.ts.
/** `scheduled_for: null` is a reserve post: stored unscheduled and placed later by `social_queue_refill()`. */
export type EnginePost = { channel: string; scheduled_for: string | null; template: string; caption: string; alt: string; image_hash: string; image_url: string };
export const TEMPLATES = ['quote','stat','checklist','split','tip','faq','pro','map','pricing','testimonial','myth','steps','seasonal','hiring','bts','lifestyle'] as const;
// Owner copy rules: established-company tone. "New Year" is a greeting, not a claim.
const BANNED = /\bnew\b(?!\s+year)|\b(launching|coming soon|best|cheaper|easy|backup)\b|#1\b/i;
const PHONE = /\(\d{3}\)\s*\d{3}-\d{4}/g;
const EXPIRED = /\bTIDY50\b|\$50 off|Tidy Laundry/i;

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
    if ((p.caption.match(PHONE) ?? []).some(n => n.replace(/\s+/g, ' ') !== '(786) 829-1141')) errs.push(`${id}: only (786) 829-1141 may appear`);
    if (!/jointidy\.co\/(founding|apply)/.test(p.caption)) errs.push(`${id}: CTA must link to /founding or /apply`);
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
