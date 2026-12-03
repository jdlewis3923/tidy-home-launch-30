import { vendorFetch } from './http.ts';
import { cronOutcome } from './cron-outcome.ts';
import { isCronAuthorized } from './cron-auth.ts';
import { requireServiceOrAdmin } from './admin-auth.ts';

export function withCronCompletion(handler: (req: Request) => Promise<Response>, requireTrusted = false) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return handler(req);
    const started = new Date().toISOString();
    const fn = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? 'unknown';
    let job = req.headers.get('x-cron-job');
    // Older scheduled service calls carry Bearer but no job header. Map only
    // their established action; manual admin sessions never become cron runs.
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!job && serviceKey && req.headers.get('Authorization') === `Bearer ${serviceKey}`) {
      const action = (await req.clone().json().catch(() => ({}))).action;
      if (fn === 'jobber-sync' && action === 'reconcile') job = 'jobber-reconcile-nightly';
      if (fn === 'jobber-sync' && action === 'poll_reports') job = 'connecteam-visit-reports-10min';
      if (fn === 'connecteam-paperwork' && (!action || action === 'sync')) job = 'connecteam-paperwork-15min';
      if (fn === 'pro-pay' && action === 'statements') job = 'pro-pay-statements-friday';
      if (fn === 'sms-status-backfill') job = 'sms-status-backfill-hourly';
    }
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
          body: JSON.stringify({ run_token: crypto.randomUUID(), job_name: job, fn, started_at: started, http_status: response.status, outcome: cronOutcome(response.status, body) }),
        });
        if (!saved.ok) console.error('[cron-completion] completion persistence failed', saved.status);
      } catch { console.error('[cron-completion] completion persistence unavailable'); }
    }
    return response;
  };
}