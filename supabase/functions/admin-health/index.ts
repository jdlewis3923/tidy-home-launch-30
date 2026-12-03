import '../_shared/http.ts'; // bounds every outbound call in this invocation (timeouts)
import { isCronStale } from '../_shared/cron-stale.ts';
// Tidy — Phase 8 admin-health endpoint.
//
// Aggregates the last 24h of integration_logs into a per-source summary so
// the /admin/health page can render a one-glance status table. Admin-only:
// the caller's JWT must resolve to a user with the `admin` role.
//
// Sources are normalized to a fixed allowlist so the response shape is
// stable even when no calls have been logged for a given source.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { corsHeaders, handleCors, jsonResponse } from '../_shared/cors.ts';
import { withLogging } from '../_shared/withLogging.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

// Every vendor Tidy depends on gets a lane. 'resend' is gone — Tidy sends
// through Brevo and never had a Resend account.
const TRACKED_SOURCES = [
  'stripe',
  'brevo',
  'twilio',
  'checkr',
  'google',
  'zapier',
  'meta_capi',
  'openai',
  'internal',
] as const;

type Source = typeof TRACKED_SOURCES[number];

interface SourceSummary {
  /**
   * healthy  — traffic, ≥95% success
   * degraded — traffic, 80–95% success
   * failing  — traffic, <80% success
   * stale    — ZERO calls in 24h. Not the same as a quiet day: a dead
   *            integration used to render identically to a healthy one.
   */
  state: 'healthy' | 'degraded' | 'failing' | 'stale';
  total_calls: number;
  success_count: number;
  error_count: number;
  warning_count: number;
  success_rate_pct: number | null;
  avg_latency_ms: number | null;
  last_call_at: string | null;
  /** Most recent error in the last 30 days, even when the 24h window is quiet. */
  last_error_message: string | null;
  last_error_event: string | null;
  last_error_at: string | null;
}

function emptySummary(): SourceSummary {
  return {
    state: 'stale',
    total_calls: 0,
    success_count: 0,
    error_count: 0,
    warning_count: 0,
    success_rate_pct: null,
    avg_latency_ms: null,
    last_call_at: null,
    last_error_message: null,
    last_error_event: null,
    last_error_at: null,
  };
}

Deno.serve(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;

  // ---------- Admin auth (same pattern as setup-stripe-catalog) ----------
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return jsonResponse({ ok: false, error: 'unauthorized' }, 401);

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) {
    return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: roleCheck } = await supabase.rpc('has_role', {
    _user_id: userData.user.id,
    _role: 'admin',
  });
  if (roleCheck !== true) {
    return jsonResponse({ ok: false, error: 'forbidden — admin role required' }, 403);
  }

  try {
    const result = await withLogging({
      source: 'internal',
      event: 'admin_health',
      payload: { caller: userData.user.id },
      fn: async () => {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

        // Pull all rows in the window. Volume is low (per-source caps at a
        // few thousand/day) so a single query + in-memory aggregation is
        // simpler than per-source SQL.
        const { data: rows, error } = await supabase
          .from('integration_logs')
          .select('source, status, latency_ms, created_at')
          .gte('created_at', since)
          .order('created_at', { ascending: false })
          .limit(10000);

        if (error) throw new Error(`integration_logs query failed: ${error.message}`);

        const sources = {} as Record<Source, SourceSummary>;
        const latencySum = {} as Record<Source, number>;
        const latencyN = {} as Record<Source, number>;
        for (const src of TRACKED_SOURCES) {
          sources[src] = emptySummary();
          latencySum[src] = 0;
          latencyN[src] = 0;
        }

        for (const row of rows ?? []) {
          const src = row.source as Source;
          if (!(src in sources)) continue; // ignore unknown sources

          const s = sources[src];
          s.total_calls += 1;
          if (row.status === 'success') s.success_count += 1;
          else if (row.status === 'error') s.error_count += 1;
          else if (row.status === 'warning') s.warning_count += 1;

          if (typeof row.latency_ms === 'number') {
            latencySum[src] += row.latency_ms;
            latencyN[src] += 1;
          }

          // Rows are sorted desc — first one we see per source is the latest.
          if (s.last_call_at === null) s.last_call_at = row.created_at as string;
        }

        // Last error per lane, looked up over 30 days so a lane that failed
        // yesterday and went quiet still shows what broke and when.
        const errSince = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const { data: errRows, error: errQueryErr } = await supabase
          .from('integration_logs')
          .select('source, event, error_message, created_at')
          .eq('status', 'error')
          .gte('created_at', errSince)
          .order('created_at', { ascending: false })
          .limit(2000);
        if (errQueryErr) console.error('[admin-health] last-error query failed', errQueryErr.message);
        for (const row of errRows ?? []) {
          const src = row.source as Source;
          if (!(src in sources) || sources[src].last_error_at) continue;
          sources[src].last_error_at = row.created_at as string;
          sources[src].last_error_event = (row.event as string) ?? null;
          sources[src].last_error_message = ((row.error_message as string | null) ?? '').slice(0, 300) || null;
        }

        for (const src of TRACKED_SOURCES) {
          const s = sources[src];
          if (s.total_calls > 0) {
            s.success_rate_pct = Math.round((s.success_count / s.total_calls) * 1000) / 10;
          }
          if (latencyN[src] > 0) {
            s.avg_latency_ms = Math.round(latencySum[src] / latencyN[src]);
          }
          // Silence is a status of its own.
          if (s.total_calls === 0) s.state = 'stale';
          else if ((s.success_rate_pct ?? 0) >= 95) s.state = 'healthy';
          else if ((s.success_rate_pct ?? 0) >= 80) s.state = 'degraded';
          else s.state = 'failing';
        }

        // Cron staleness alarm covering every scheduled job.
        //
        // Read from public.cron_health_snapshot, not admin_cron_health(): cron.job
        // carries row-level security keyed to the calling role, so over HTTP the
        // RPC came back empty (and, on a long history, timed out) and this panel
        // silently reported "no scheduled jobs" — the watchdog's own blind spot.
        // An hourly in-database job records the snapshot instead.
        let cron: unknown[] = [];
        let cron_stale_count = 0;
        let cron_captured_at: string | null = null;
        try {
          // supabase-js returns errors in the envelope, it does not throw.
          const { data: cronRows, error: cronErr } = await supabase
            .from('cron_completion_health')
            .select('jobname, schedule, active, last_run_at, last_status, last_message, minutes_since, stale, captured_at, http_status, http_error, http_at')
            .order('jobname');
          if (cronErr) console.error('[admin-health] cron_health_snapshot failed', cronErr.message);
          cron = ((cronRows as Array<{ schedule: string; minutes_since: number | null; active: boolean; stale: boolean }>) ?? [])
            .map((c) => ({ ...c, stale: isCronStale(c.schedule, c.minutes_since, c.active !== false, c.stale) }));
          // The column is `stale`, not `is_stale`; the old filter always counted 0.
          cron_stale_count = (cron as Array<{ stale?: boolean; active?: boolean }>).filter((c) => c.active !== false && c.stale).length;
          cron_captured_at =
            (cron[0] as { captured_at?: string } | undefined)?.captured_at ?? null;
        } catch (e) {
          console.error('[admin-health] cron_health_snapshot threw', (e as Error).message);
        }

        return {
          ok: true as const,
          period: '24h' as const,
          as_of: new Date().toISOString(),
          total_rows_scanned: rows?.length ?? 0,
          sources,
          stale_sources: TRACKED_SOURCES.filter((s) => sources[s].total_calls === 0),
          cron,
          cron_stale_count,
          cron_captured_at,
        };
      },
    });

    return jsonResponse(result, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'unknown error';
    console.error('[admin-health] failed', message);
    return jsonResponse({ ok: false, error: message }, 500);
  }
});
