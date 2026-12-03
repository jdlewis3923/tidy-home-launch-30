import { vendorFetch } from './http.ts';
import { cronOutcome } from './cron-outcome.ts';
import { isCronAuthorized } from './cron-auth.ts';
import { requireServiceOrAdmin } from './admin-auth.ts';
import { scheduledJobIdentity } from './cron-job-identity.ts';

export function withCronCompletion(handler: (req: Request) => Promise<Response>, requireTrusted = false) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return handler(req);
    const started = new Date().toISOString();
    const fn = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? 'unknown';
    let job = req.headers.get('x-cron-job');
    // Older scheduled service calls carry Bearer but no job header. Map only
    // their established action; manual admin sessions never become cron runs.
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const servicePresented = req.headers.get('x-cron-key') ?? req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    const trusted = !!serviceKey && servicePresented === serviceKey;
    const requestBody = await req.clone().json().catch(() => ({}));
    // Vault-key schedules (x-cron-key) are scheduled calls too; before this they
    // never mapped to a job name and showed only "received" in Admin Health.
    const cronAuthorized = trusted || (await isCronAuthorized(req));
    const dryRun = requestBody?.dry_run === true;
    if (!job) job = scheduledJobIdentity(fn, requestBody, cronAuthorized);
    // Header names alone are not proof of a scheduled call. Authenticate them
    // before writing privileged completion evidence. An admin may record a
    // dry run (no messages, money or writes) under the job's own name.
    if (job && !cronAuthorized && !(dryRun && (await requireServiceOrAdmin(req)).ok)) job = null;
    let response: Response;
    try {
      if (requireTrusted && !(await isCronAuthorized(req))) {
        const auth = await requireServiceOrAdmin(req);
        if (!auth.ok) response = new Response(JSON.stringify({ ok: false, error: auth.error }), { status: auth.status });
        else response = await handler(req);
      } else response = await handler(req);
    } catch {
      response = new Response(JSON.stringify({ ok: false, error: 'Scheduled operation failed' }), { status: 500 });
    }
    if (!job) return response;
    const body = await response.clone().json().catch(() => ({}));
    const url = Deno.env.get('SUPABASE_URL'); const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (url && key) {
      try {
        const saved = await vendorFetch(`${url}/rest/v1/cron_completions`, {
          method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ run_token: crypto.randomUUID(), job_name: job, fn: dryRun ? `${fn}:dry-run` : fn, started_at: started, http_status: response.status, outcome: cronOutcome(response.status, body) }),
        });
        if (!saved.ok) console.error('[cron-completion] completion persistence failed', saved.status);
      } catch { console.error('[cron-completion] completion persistence unavailable'); }
    }
    return response;
  };
}