// Loads a pre-rendered content-engine bank (manifest on the Tidy CDN) into the social calendar.
// Admin/service only. {manifest_url, dry_run?}. Validates every rule before writing; idempotent by image hash.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { reviewFlags, validateBatch, type EnginePost } from '../_shared/social-engine-rules.ts';

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const auth = await requireServiceOrAdmin(req); if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
  const body = await req.json().catch(() => ({}));
  const url = String(body.manifest_url ?? '');
  if (!/^https:\/\/jointidy\.co\/__l5e\/assets-v1\/[a-f0-9-]+\/[a-zA-Z0-9._-]+\.json$/.test(url)) return jsonResponse({ error: 'manifest_url must be a Tidy CDN json' }, 400);
  const posts = await (await fetch(url, { redirect: 'error' })).json() as EnginePost[];
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: have } = await sb.from('social_launch_posts').select('image_hash').not('image_hash', 'is', null);
  const existing = new Set((have ?? []).map((r: { image_hash: string }) => r.image_hash));
  const fresh = posts.filter(p => !existing.has(p.image_hash));
  const errors = validateBatch(fresh, existing);
  const review = reviewFlags(fresh);
  const flagged = new Set(fresh.filter(p => reviewFlags([p]).length).map(p => p.image_hash));
  if (errors.length || body.dry_run) return jsonResponse({ dry_run: !!body.dry_run, total: posts.length, to_insert: fresh.length, errors, review }, errors.length ? 422 : 200);
  const inserted: string[] = []; const failed: { day: string; error: string }[] = [];
  const { data: top } = await sb.from('social_launch_posts').select('post_number').order('post_number', { ascending: false }).limit(1).maybeSingle();
  let num = Math.max(2000, (top?.post_number ?? 0) + 1);
  for (const p of fresh) {
    const spare = !p.scheduled_for;
    const row = { post_number: num++, source_key: `engine:${p.image_hash}`, channel: p.channel, scheduled_for: p.scheduled_for, is_spare: spare, title: `[engine] ${p.template} ${p.scheduled_for?.slice(0, 10) ?? 'reserve'}`, caption: p.caption, template_copy: p.caption,
      image_url: p.image_url, image_filename: p.image_url.split('/').pop(), image_hash: p.image_hash, image_subject: `template: ${p.template}`, notes: `alt: ${p.alt}${p.channel === 'google_business' && p.cta_url ? `\ncta: SIGN_UP ${p.cta_url}` : ''}${p.credit ? `\nphoto: ${p.credit}` : ''}${flagged.has(p.image_hash) ? '\nREVIEW: lawn copy needs a photo with visible grass' : ''}`,
      media_kind: 'image', theme: 'content-engine', manual_schedule: true, status: 'draft' };
    const { data, error } = await sb.from('social_launch_posts').insert(row).select('id').single();
    if (error) { failed.push({ day: p.scheduled_for ?? 'reserve', error: error.message }); continue; }
    if (spare) { inserted.push(data.id); continue; } // reserve posts stay unscheduled until the daily top-up places them
    const { error: e2 } = await sb.from('social_launch_posts').update({ status: 'scheduled' }).eq('id', data.id);
    if (e2) failed.push({ day: p.scheduled_for ?? 'reserve', error: e2.message }); else inserted.push(data.id);
  }
  return jsonResponse({ inserted: inserted.length, failed, review });
});
