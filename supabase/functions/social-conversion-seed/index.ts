// Loads the curated twice-daily posts (manifest on the Tidy CDN) into the social calendar as DRAFTS for owner approval.
// Admin/service only. {manifest_url, dry_run?}. Refuses the whole batch if any rule fails; re-running refreshes rows that are still drafts.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { validateConversion, type ConvPost } from '../_shared/social-conversion-rules.ts';

const Body = z.object({ manifest_url: z.string().regex(/^https:\/\/jointidy\.co\/__l5e\/assets-v1\/[a-f0-9-]+\/[a-zA-Z0-9._-]+\.json$/), dry_run: z.boolean().optional() });
Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const auth = await requireServiceOrAdmin(req); if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ error: parsed.error.flatten().fieldErrors }, 400);
  const res = await fetch(parsed.data.manifest_url, { redirect: 'error' });
  if (!res.ok) return jsonResponse({ error: `Manifest unavailable [${res.status}]` }, 502);
  const posts = await res.json() as ConvPost[];
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const keys = posts.map(p => `conv:${p.id}`);
  const { data: have, error: haveError } = await sb.from('social_launch_posts').select('image_hash, source_key, status').limit(5000);
  if (haveError) return jsonResponse({ error: haveError.message }, 500);
  // An image counts as used unless it belongs to the same draft being refreshed.
  const used = new Set((have ?? []).filter(r => r.image_hash && !keys.includes(r.source_key ?? '')).map(r => r.image_hash as string));
  const locked = new Set((have ?? []).filter(r => keys.includes(r.source_key ?? '') && r.status !== 'draft').map(r => r.source_key as string));
  const errors = validateConversion(posts, used);
  const counts: Record<string, number> = {}; posts.forEach(p => { counts[p.channel] = (counts[p.channel] ?? 0) + 1; });
  if (errors.length || parsed.data.dry_run) return jsonResponse({ dry_run: !!parsed.data.dry_run, total: posts.length, counts, errors }, errors.length ? 422 : 200);
  const { data: top } = await sb.from('social_launch_posts').select('post_number').order('post_number', { ascending: false }).limit(1).maybeSingle();
  let num = Math.max(5000, (top?.post_number ?? 0) + 1); let stored = 0; const failed: { id: string; error: string }[] = [];
  for (const p of posts) {
    const key = `conv:${p.id}`; if (locked.has(key)) continue; // already approved, rejected or posted: never rewritten
    const first = p.images[0] ?? null;
    const notes = [`Curated post (${p.angle}, ${p.layout}, ${p.slot === 'am' ? 'morning' : 'evening'} slot). Draft: waiting for owner approval.`, ...p.images.flatMap(i => [`alt: ${i.alt}`, `photo: ${i.photo}`]), p.cta ? `cta: ${p.cta.type} ${p.cta.url}` : null].filter(Boolean).join('\n');
    const row = { source_key: key, channel: p.channel, scheduled_for: zoned(p.date, p.time), title: `[curated] ${p.angle} ${p.date} ${p.slot}`, caption: p.caption, template_copy: p.caption,
      image_url: first?.url ?? null, image_filename: first?.url.split('/').pop() ?? null, image_hash: first?.hash ?? null, image_subject: `curated: ${p.angle} (${p.layout})`, notes, media_kind: first ? 'image' : 'text', theme: 'v4', manual_schedule: true,
      status: 'draft', format: p.layout === 'carousel' ? 'carousel' : !first ? 'text' : p.channel === 'google_business' ? 'update' : 'photo', slides: p.images.map(i => ({ url: i.url, alt: i.alt })), waiting_reason: 'Draft: waiting for owner approval' };
    const { data: old } = await sb.from('social_launch_posts').select('id').eq('source_key', key).maybeSingle();
    const { error } = old ? await sb.from('social_launch_posts').update(row).eq('id', old.id).eq('status', 'draft') : await sb.from('social_launch_posts').insert({ ...row, post_number: num++ });
    if (error) failed.push({ id: p.id, error: error.message }); else stored++;
  }
  return jsonResponse({ stored, skipped_already_decided: locked.size, failed, counts });
});
/** A wall-clock time in Miami as an instant (handles the winter offset; these posts run Dec–Jan). */
function zoned(date: string, time: string): string {
  const guess = new Date(`${date}T${time}:00Z`);
  const shown = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(guess);
  const g = (t: string) => Number(shown.find(x => x.type === t)!.value);
  const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'));
  return new Date(guess.getTime() - (asUtc - guess.getTime())).toISOString();
}
