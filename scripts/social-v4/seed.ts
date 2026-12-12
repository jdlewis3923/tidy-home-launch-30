// Turns scripts/social-v4/content.json + the rendered images into SQL that stores the v4 posts as DRAFTS.
// Run: bun scripts/social-v4/seed.ts <rendered out dir> <sql file>. Re-running refreshes rows that are still drafts and never touches any other status. Refuses to write if any rule in validateV4 fails.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { validateV4, type V4Post } from '../../supabase/functions/_shared/social-v4-rules.ts';

const [out, sqlFile, ...only] = process.argv.slice(2); // optional post-id prefixes (e.g. nd gb): seed just those
const dir = new URL('.', import.meta.url).pathname;
const content = JSON.parse(readFileSync(`${dir}content.json`, 'utf8'));
const manifest = JSON.parse(readFileSync(`${out}/manifest.json`, 'utf8')) as Record<string, { files: string[]; document: string | null }>;
const cdn = (f: string) => `https://jointidy.co${JSON.parse(readFileSync(`${dir}../../social-assets/v4-2026-12/tidy-v4-${f}.asset.json`, 'utf8')).url}`;
const q = (v: unknown) => v == null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`;
// deno-lint-ignore no-explicit-any
const slideText = (s: any) => [s.eyebrow, s.num && s.title ? `${s.num} ${s.title}` : s.title, s.line, ...(s.lines ?? []), s.sub, s.cta, s.cta_note, s.foot].filter(Boolean).join('. ').replace(/\n/g, ' ');
// deno-lint-ignore no-explicit-any
const alt = (s: any) => s.photo ? `${String(content.photos[s.photo]).replace(/ \(.*\)$/, '')}${slideText(s) ? `, with the words: ${slideText(s)}` : ''}` : `Navy card with the words: ${slideText(s)}`;

// deno-lint-ignore no-explicit-any
const posts = (content.posts as any[]).filter(p => !only.length || only.some(o => p.id.startsWith(o))).map(p => {
  const m = manifest[p.id]; const slides = (p.slides ?? []).map((s: unknown, i: number) => ({ url: cdn(m.files[i]), alt: alt(s) }));
  // deno-lint-ignore no-explicit-any
  const credits = [...new Set((p.slides ?? []).map((s: any) => s.photo).filter(Boolean))] as string[];
  const rule: V4Post = { id: p.id, channel: p.channel, date: p.date, time: p.time, format: p.format, caption: p.caption, pillar: p.pillar, slides, slideText: (p.slides ?? []).map(slideText).join('\n'), poll: p.poll, grass: p.grass, hasPhoto: credits.length > 0, holiday: p.holiday, place: p.place, cta: p.cta };
  return { p, m, slides, credits, rule };
});
const errors = validateV4(posts.map(x => x.rule));
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }

const rows = posts.map(({ p, m, slides, credits }, i) => {
  const hash = m.files[0] ? createHash('sha256').update(readFileSync(`${out}/${m.files[0]}`)).digest('hex') : null;
  const notes = [`v4 draft for owner approval. ${p.summary}`, slides[0] ? `alt: ${slides[0].alt}` : null,
    ...credits.map(c => `photo: https://www.pexels.com/photo/${c}/ · ${content.photos[c]}`),
    p.cta ? `cta: ${p.cta.type}${p.cta.url ? ` ${p.cta.url}` : ''}` : null,
    ['nextdoor', 'google_business'].includes(p.channel) ? 'Once approved: same daily queue as the current Nextdoor/Google posts; replaces the old post on its date.' : null].filter(Boolean).join('\n');
  return `(${[q(p.channel), `(SELECT coalesce(max(post_number),0) FROM social_launch_posts) + ${i + 1}`, `${q(`${p.date} ${p.time}`)}::timestamp AT TIME ZONE 'America/New_York'`,
    q(`[v4] ${p.summary}`), q(p.caption), q(p.caption), q(slides[0]?.url), q(m.files[0] ? `tidy-v4-${m.files[0]}` : null), q(hash), q(`v4: ${p.format}`), q(notes),
    q(slides.length ? 'image' : 'text'), q('v4'), 'true', q('draft'), q(`v4:${p.id}`), q(p.format), q(p.pillar), slides.length ? `${q(JSON.stringify(slides))}::jsonb` : 'NULL',
    p.poll ? `${q(JSON.stringify(p.poll))}::jsonb` : 'NULL', q(m.document ? cdn(m.document) : null), q('Draft: waiting for owner approval')].join(', ')})`;
});
writeFileSync(sqlFile, `INSERT INTO social_launch_posts (channel, post_number, scheduled_for, title, caption, template_copy, image_url, image_filename, image_hash, image_subject, notes, media_kind, theme, manual_schedule, status, source_key, format, pillar, slides, poll, document_url, waiting_reason)\nVALUES\n${rows.join(',\n')}\nON CONFLICT (source_key) WHERE source_key IS NOT NULL DO UPDATE SET title = EXCLUDED.title, caption = EXCLUDED.caption, template_copy = EXCLUDED.template_copy, image_url = EXCLUDED.image_url, image_filename = EXCLUDED.image_filename, image_hash = EXCLUDED.image_hash, image_subject = EXCLUDED.image_subject, notes = EXCLUDED.notes, media_kind = EXCLUDED.media_kind, format = EXCLUDED.format, slides = EXCLUDED.slides, document_url = EXCLUDED.document_url\nWHERE social_launch_posts.status = 'draft';\n`);
console.log(`${rows.length} drafts written to ${sqlFile}`);
