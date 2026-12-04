import '../_shared/http.ts'; // bounds every outbound call in this invocation (timeouts)
// Tidy — visit-photo-retention.
//
// Visit photos are retained permanently. This scheduled job only maintains
// the separate closed damage-claim attachment policy; member photo access
// expires at read/sign time, never by deleting visit photos.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { isCronAuthorized } from '../_shared/cron-auth.ts';
import { withCronCompletion } from '../_shared/cron-completion.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RETENTION_DAYS = 30;

Deno.serve(withCronCompletion(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;
  if (!(await isCronAuthorized(req))) return jsonResponse({ ok: false, error: 'unauthorized' }, 401);

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const result: Record<string, unknown> = { cutoff };

  try {
    result.visit_photos_deleted = 0;
    result.visit_photo_policy = 'permanent_internal_30_day_member_access';

    // ---------- 2. claim photos, 30 days after the claim closes ----------
    const { data: closedClaims, error: claimErr } = await admin
      .from('damage_claims')
      .select('id, photo_paths')
      .eq('status', 'closed')
      .lt('closed_at', cutoff)
      .is('photos_purged_at', null)
      .limit(200);
    if (claimErr) throw new Error(`damage_claims read failed: ${claimErr.message}`);

    const claimPaths = (closedClaims ?? []).flatMap((c) => c.photo_paths ?? []);
    let claimPhotosDeleted = 0;
    if (closedClaims && closedClaims.length > 0) {
      if (claimPaths.length > 0) {
        const { error: claimStorageErr } = await admin.storage.from('claim-photos').remove(claimPaths);
        if (claimStorageErr) throw new Error(`claim-photos storage delete failed: ${claimStorageErr.message}`);
        claimPhotosDeleted = claimPaths.length;
      }
      // Mark purged so the next run does not reprocess them.
      const { error: purgeErr } = await admin
        .from('damage_claims')
        .update({ photos_purged_at: new Date().toISOString() })
        .in('id', closedClaims.map((c) => c.id));
      if (purgeErr) throw new Error(`damage_claims purge mark failed: ${purgeErr.message}`);
    }
    result.claim_photos_deleted = claimPhotosDeleted;

    await admin.from('integration_logs').insert({
      source: 'internal',
      event: 'visit_photo_retention',
      status: 'ok',
      detail: JSON.stringify(result),
    });

    return jsonResponse({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    await admin.from('integration_logs').insert({
      source: 'internal',
      event: 'visit_photo_retention',
      status: 'error',
      detail: message,
    });
    return jsonResponse({ ok: false, error: message, ...result }, 500);
  }
}));
