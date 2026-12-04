import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { hasPhotoSharingConsent, PHOTO_SHARING_VERSION } from '../_shared/photo-sharing-consent.ts';
import { GOOGLE_BUSINESS_LOCATION, GOOGLE_REVIEW_URL, googleMediaDryRun } from '../_shared/google-photo-dry-run.ts';

const Input = z.union([
  z.object({ action: z.literal('preview').default('preview'), visit_id: z.string().uuid(), privacy_reviewed: z.literal(true) }),
  z.object({ action: z.literal('self_test') }),
]);

type Db = ReturnType<typeof createClient>;
const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
async function photoToken(path: string, secret: string) {
  const payload = base64url(new TextEncoder().encode(JSON.stringify({ path, exp: Math.floor(Date.now() / 1000) + 600 })));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = base64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))));
  return `${payload}.${signature}`;
}
async function verifiedPhotoPath(token: string, secret: string) {
  const [payload, supplied] = token.split('.');
  if (!payload || !supplied) return null;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const decode = (value: string) => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
  if (!await crypto.subtle.verify('HMAC', key, decode(supplied), new TextEncoder().encode(payload))) return null;
  const parsed = JSON.parse(new TextDecoder().decode(decode(payload)));
  if (!Number.isInteger(parsed.exp) || parsed.exp < Math.floor(Date.now() / 1000) || typeof parsed.path !== 'string' || !parsed.path.startsWith('jobber/') || parsed.path.includes('..')) return null;
  return parsed.path as string;
}
async function previewVisit(db: Db, visitId: string, privacyReviewed: boolean) {
  const { data: visit, error } = await db.from('jobber_visits').select('id,user_id,status,before_photos,after_photos,is_test').eq('id', visitId).maybeSingle();
  if (error) return { status: 500, body: { ok: false, error: error.message } };
  if (!visit) return { status: 404, body: { ok: false, error: 'visit_not_found' } };
  if (visit.status !== 'complete') return { status: 409, body: { ok: false, error: 'visit_not_complete' } };
  if (!visit.user_id || !await hasPhotoSharingConsent(db, visit.user_id)) return { status: 403, body: { ok: false, error: 'photo_consent_required' } };
  if (!privacyReviewed) return { status: 409, body: { ok: false, error: 'privacy_review_required' } };
  const pick = (value: unknown) => {
    const path = Array.isArray(value) ? value[0] : null;
    return typeof path === 'string' && path.startsWith('storage:') ? path.slice(8) : null;
  };
  const beforePath = pick(visit.before_photos), afterPath = pick(visit.after_photos);
  if (!beforePath || !afterPath) return { status: 409, body: { ok: false, error: 'internal_before_and_after_photos_required' } };
  const [before, after] = await Promise.all([beforePath, afterPath].map(path => db.storage.from('visit-photos').createSignedUrl(path, 600)));
  if (!before.data?.signedUrl || !after.data?.signedUrl) return { status: 409, body: { ok: false, error: 'photo_signing_failed' } };
  const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const base = Deno.env.get('SUPABASE_URL') ?? '';
  const [beforeToken, afterToken] = await Promise.all([photoToken(beforePath, secret), photoToken(afterPath, secret)]);
  const requests = [
    googleMediaDryRun('before', `${base}/functions/v1/google-photo-preview?token=${encodeURIComponent(beforeToken)}`, true),
    googleMediaDryRun('after', `${base}/functions/v1/google-photo-preview?token=${encodeURIComponent(afterToken)}`, true),
  ];
  return { status: 200, body: {
    ok: true,
    dry_run: true,
    published: false,
    location: `locations/${GOOGLE_BUSINESS_LOCATION}`,
    review_url: GOOGLE_REVIEW_URL,
    consent_version: PHOTO_SHARING_VERSION,
    privacy_reviewed: true,
    photos: [{ kind: 'before', url: before.data.signedUrl }, { kind: 'after', url: after.data.signedUrl }],
    requests,
  } };
}

async function selfTest(db: Db) {
  const email = `agent-test+google-${crypto.randomUUID()}@example.com`;
  const { data: account, error: authError } = await db.auth.admin.createUser({ email, password: `Aa1-${crypto.randomUUID()}`, email_confirm: true });
  if (authError || !account.user) throw authError ?? new Error('test_user_missing');
  const uid = account.user.id, visitId = crypto.randomUUID(), providerId = `audit-google-${crypto.randomUUID()}`;
  const paths = [`jobber/${visitId}/before-1.png`, `jobber/${visitId}/after-1.png`];
  const evidence: Record<string, unknown> = { no_google_writes: true, no_messages: true, no_charges: true };
  try {
    const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8WQAAAAASUVORK5CYII='), c => c.charCodeAt(0));
    for (const path of paths) {
      const { error } = await db.storage.from('visit-photos').upload(path, bytes, { contentType: 'image/png', upsert: true });
      if (error) throw error;
    }
    const { error: visitError } = await db.from('jobber_visits').insert({ id: visitId, jobber_visit_id: providerId, user_id: uid, service_line: 'cleaning', status: 'complete', completed_at: new Date().toISOString(), start_at: new Date().toISOString(), before_photos: [`storage:${paths[0]}`], after_photos: [`storage:${paths[1]}`], is_test: true });
    if (visitError) throw visitError;
    const blocked = await previewVisit(db, visitId, true);
    evidence.consent_blocked = blocked.status === 403 && blocked.body.error === 'photo_consent_required';
    const { error: profileError } = await db.from('profiles').update({ photo_sharing_consent: true }).eq('user_id', uid);
    if (profileError) throw profileError;
    const { error: consentError } = await db.from('user_consents').insert({ user_id: uid, email, kind: 'photo_sharing', granted: true, version: PHOTO_SHARING_VERSION, wording: 'isolated dry-run test' });
    if (consentError) throw consentError;
    const privacyBlocked = await previewVisit(db, visitId, false);
    evidence.privacy_review_blocked = privacyBlocked.status === 409;
    const preview = await previewVisit(db, visitId, true);
    evidence.preview_status = preview.status;
    evidence.dry_run = preview.body.dry_run === true && preview.body.published === false;
    evidence.two_media_requests = preview.body.requests?.length === 2;
    evidence.correct_location = preview.body.location === `locations/${GOOGLE_BUSINESS_LOCATION}`;
    evidence.review_url = preview.body.review_url;
    evidence.payload_has_no_member_fields = !JSON.stringify(preview.body.requests).includes(uid) && !JSON.stringify(preview.body.requests).includes(visitId);
    const opaque = await fetch(preview.body.requests[0].body.sourceUrl);
    evidence.opaque_photo_readback = opaque.ok && opaque.headers.get('content-type') === 'image/png';
    await opaque.arrayBuffer();
    const invalid = await fetch(preview.body.requests[0].body.sourceUrl.replace(/\?token=.*$/, '?token=invalid'));
    evidence.invalid_token_blocked = invalid.status === 403;
    await invalid.arrayBuffer();
    evidence.pass = Object.entries(evidence).filter(([key]) => ['consent_blocked','privacy_review_blocked','dry_run','two_media_requests','correct_location','payload_has_no_member_fields','opaque_photo_readback','invalid_token_blocked'].includes(key)).every(([, value]) => value === true);
    return evidence;
  } finally {
    await db.storage.from('visit-photos').remove(paths);
    await db.from('jobber_visits').delete().eq('id', visitId).eq('is_test', true);
    await db.from('user_consents').delete().eq('user_id', uid).eq('kind', 'photo_sharing');
    await db.auth.admin.deleteUser(uid);
    evidence.cleaned = { user_id: uid, visit_id: visitId, provider_visit_id: providerId };
  }
}

Deno.serve(async req => {
  const pre = handleCors(req); if (pre) return pre;
  if (req.method === 'GET') {
    const token = new URL(req.url).searchParams.get('token') ?? '';
    const path = await verifiedPhotoPath(token, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '').catch(() => null);
    if (!path) return jsonResponse({ ok: false, error: 'invalid_or_expired_photo_token' }, 403);
    const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.storage.from('visit-photos').download(path);
    if (error || !data) return jsonResponse({ ok: false, error: 'photo_not_found' }, 404);
    return new Response(data, { headers: { 'Content-Type': data.type || 'image/jpeg', 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
  }
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
  const auth = await requireServiceOrAdmin(req);
  if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
  const parsed = Input.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ ok: false, error: 'invalid_body' }, 400);
  const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    if (parsed.data.action === 'self_test') {
      if (auth.kind !== 'service_role') return jsonResponse({ ok: false, error: 'service_role_required' }, 403);
      return jsonResponse({ ok: true, result: await selfTest(db) });
    }
    const result = await previewVisit(db, parsed.data.visit_id, parsed.data.privacy_reviewed);
    return jsonResponse(result.body, result.status);
  } catch (error) {
    return jsonResponse({ ok: false, error: String(error) }, 500);
  }
});
