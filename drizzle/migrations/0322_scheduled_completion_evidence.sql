CREATE TABLE public.cron_completions(run_token uuid PRIMARY KEY,job_name text NOT NULL,fn text NOT NULL,started_at timestamptz NOT NULL,finished_at timestamptz NOT NULL DEFAULT now(),http_status integer NOT NULL,outcome text NOT NULL CHECK(outcome IN('completed','partial','failed','refused','skipped')));
GRANT ALL ON public.cron_completions TO service_role;
REVOKE ALL ON public.cron_completions FROM anon,authenticated;
ALTER TABLE public.cron_completions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trusted operation completion writer" ON public.cron_completions FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE INDEX cron_completions_job_time ON public.cron_completions(job_name,finished_at DESC);
CREATE VIEW public.cron_completion_health WITH(security_invoker=true) AS
SELECT s.jobid,s.jobname,s.schedule,s.active,coalesce(c.started_at,s.last_run_at) AS last_run_at,
CASE WHEN c.run_token IS NOT NULL THEN c.outcome WHEN s.last_status='refused' THEN 'refused' WHEN s.last_status='succeeded' THEN 'received' ELSE 'unverified' END AS last_status,
CASE WHEN c.run_token IS NOT NULL THEN 'Actual handler response recorded; review business counters separately' WHEN s.last_status='succeeded' THEN 'Authorized receipt is not completion' ELSE 'Completion unverified' END AS last_message,
s.expected_interval_minutes,s.minutes_since,(s.stale OR c.outcome IN('failed','refused')) AS stale,s.captured_at,
c.http_status,CASE WHEN c.outcome IN('failed','refused') THEN 'Actual handler failure' WHEN c.run_token IS NULL THEN 'Completion unverified' ELSE NULL END AS http_error,c.finished_at AS http_at
FROM public.cron_health_snapshot s LEFT JOIN LATERAL(SELECT x.* FROM public.cron_completions x WHERE x.job_name=s.jobname AND (s.last_run_at IS NULL OR x.started_at>=s.last_run_at) ORDER BY x.started_at DESC LIMIT 1)c ON true;
GRANT SELECT ON public.cron_completion_health TO service_role;
REVOKE ALL ON public.cron_completion_health FROM anon,authenticated;