import '../_shared/http.ts';
// Archives one Connecteam user by numeric ID (owner-requested removals). Archiving never
// messages the person. Service/admin only. Logs a PII-free result to integration_logs so a
// queued retry knows when to stop.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { ct } from '../_shared/connecteam.ts';

const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });
const reply = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const auth = await requireServiceOrAdmin(req);
  if (!auth.ok) return reply({ error: auth.error }, auth.status);
  const { user_id, dry_run } = await req.json().catch(() => ({}));
  const id = Number(user_id);
  if (!Number.isInteger(id) || id <= 0) return reply({ error: 'user_id required' }, 400);
  if (dry_run) return reply({ ok: true, dry_run: true, user_id: id });
  const log = (status: 'success' | 'error', detail: Record<string, unknown>, error_message?: string) =>
    db.from('integration_logs').insert({ source: 'internal', event: 'connecteam_archive_user', status, detail: { user_id: id, ...detail }, error_message });
  try {
    let already = false;
    try {
      await ct('DELETE', '/users/v1/users?deletionType=archive', [id]);
    } catch (e) {
      const m = String((e as Error).message);
      if (/already archived|\[404\]/i.test(m)) already = true; else throw e;
    }
    const check = await ct<any>('GET', `/users/v1/users?userIds=${id}&userStatus=archived`).catch(() => null);
    const archived = already || !!check?.data?.users?.some((u: any) => Number(u.userId) === id);
    await log('success', { archived, already_archived: already });
    return reply({ ok: true, archived, already_archived: already });
  } catch (e) {
    const m = String((e as Error).message).slice(0, 300);
    await log('error', {}, m);
    return reply({ error: 'connecteam_archive_failed', details: m }, /429|limit/i.test(m) ? 429 : 502);
  }
});
