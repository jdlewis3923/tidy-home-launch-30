-- Disk-IO reduction (Dec 21): indexes for time-range reads and pruning, 14-day KPI history,
-- one nightly batched housekeeping job instead of pruning inside frequent jobs.
CREATE INDEX IF NOT EXISTS kpi_snapshots_computed_at_idx ON public.kpi_snapshots (computed_at);
CREATE INDEX IF NOT EXISTS idx_kpi_snap_code_time ON public.kpi_snapshots (kpi_code, computed_at DESC);
CREATE INDEX IF NOT EXISTS cron_runs_scheduled_at_idx ON public.cron_runs (scheduled_at);
CREATE INDEX IF NOT EXISTS cron_acks_at_idx ON public.cron_acks (at);
CREATE INDEX IF NOT EXISTS integration_logs_created_at_idx ON public.integration_logs (created_at);
-- Exact duplicate of cron_runs_job_scheduled_idx: every insert was maintaining both.
DROP INDEX IF EXISTS public.cron_runs_job_recent_idx;

CREATE OR REPLACE FUNCTION public.kpi_snapshots_prune()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE n integer;
BEGIN
  IF NOT public.is_service_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.kpi_snapshots WHERE id IN (
    SELECT id FROM public.kpi_snapshots WHERE computed_at < now() - interval '14 days' ORDER BY computed_at LIMIT 5000);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $fn$;

CREATE OR REPLACE FUNCTION public.db_housekeeping_nightly()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE n integer; i integer; kpi integer := 0; jrd integer := 0; runs integer := 0; acks integer := 0; logs integer := 0;
BEGIN
  IF NOT public.is_service_caller() THEN RAISE EXCEPTION 'not authorized'; END IF;
  -- Each table: batches of at most 5000 (KPI) / 2000 rows, capped at 10 batches a night.
  FOR i IN 1..10 LOOP
    n := public.kpi_snapshots_prune(); kpi := kpi + n; EXIT WHEN n < 5000;
  END LOOP;
  FOR i IN 1..10 LOOP
    DELETE FROM cron.job_run_details WHERE runid IN (
      SELECT runid FROM cron.job_run_details WHERE start_time < now() - interval '3 days' LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT; jrd := jrd + n; EXIT WHEN n < 2000;
  END LOOP;
  FOR i IN 1..10 LOOP
    DELETE FROM public.cron_runs WHERE id IN (
      SELECT id FROM public.cron_runs WHERE scheduled_at < now() - interval '14 days' ORDER BY scheduled_at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT; runs := runs + n; EXIT WHEN n < 2000;
  END LOOP;
  FOR i IN 1..10 LOOP
    DELETE FROM public.cron_acks WHERE id IN (
      SELECT id FROM public.cron_acks WHERE at < now() - interval '14 days' ORDER BY at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT; acks := acks + n; EXIT WHEN n < 2000;
  END LOOP;
  FOR i IN 1..10 LOOP
    DELETE FROM public.integration_logs WHERE id IN (
      SELECT id FROM public.integration_logs WHERE created_at < now() - interval '60 days' ORDER BY created_at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT; logs := logs + n; EXIT WHEN n < 2000;
  END LOOP;
  RETURN jsonb_build_object('kpi_snapshots', kpi, 'job_run_details', jrd, 'cron_runs', runs, 'cron_acks', acks, 'integration_logs', logs);
END $fn$;
REVOKE ALL ON FUNCTION public.db_housekeeping_nightly() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.db_housekeeping_nightly() TO service_role;

CREATE OR REPLACE FUNCTION public.capture_cron_health()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $fn$
DECLARE
  v_rows integer;
BEGIN
  IF NOT public.is_service_caller() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  -- History pruning lives in db_housekeeping_nightly(); this function only reads the
  -- newest row per job through the (job_name, time DESC) indexes.

  DELETE FROM public.cron_health_snapshot WHERE jobid IS NOT NULL;

  INSERT INTO public.cron_health_snapshot (
    jobid, jobname, schedule, active, last_run_at, last_status, last_message,
    expected_interval_minutes, minutes_since, stale, captured_at,
    http_status, http_error, http_at
  )
  SELECT
    j.jobid,
    j.jobname::text,
    j.schedule::text,
    j.active,
    d.scheduled_at,
    CASE
      WHEN d.scheduled_at IS NULL THEN NULL
      WHEN a.authorized IS FALSE THEN 'refused'
      WHEN a.at IS NOT NULL AND a.at >= d.scheduled_at THEN 'succeeded'
      WHEN a.at IS NULL THEN 'no_ack'
      ELSE 'no_ack_for_last_dispatch'
    END,
    CASE
      WHEN d.scheduled_at IS NULL THEN 'no HTTP dispatch recorded (pure SQL job or never dispatched)'
      WHEN a.authorized IS FALSE THEN 'function refused the cron credential'
      WHEN a.at IS NOT NULL AND a.at < d.scheduled_at THEN 'dispatched but the function never ran'
      WHEN a.at IS NULL THEN 'no acknowledgement recorded yet'
      ELSE ''
    END,
    public.cron_expected_interval_minutes(j.schedule),
    round(extract(epoch FROM (now() - d.scheduled_at)) / 60.0, 1),
    (
      -- Dispatch itself stopped happening.
      (d.scheduled_at IS NOT NULL
        AND now() - d.scheduled_at > (public.cron_expected_interval_minutes(j.schedule) * 3) * interval '1 minute')
      -- The function acknowledged before and has now stopped answering.
      OR (a.at IS NOT NULL
          AND d.scheduled_at IS NOT NULL
          AND d.scheduled_at < now() - interval '5 minutes'
          AND a.at < d.scheduled_at)
      -- The credential was refused: a 401 nobody could see before.
      OR a.authorized IS FALSE
    ),
    now(),
    CASE WHEN a.authorized IS FALSE THEN 401
         WHEN a.at IS NOT NULL AND d.scheduled_at IS NOT NULL AND a.at >= d.scheduled_at THEN 200
         ELSE NULL END,
    CASE WHEN a.authorized IS FALSE THEN 'function refused the cron credential'
         WHEN a.at IS NOT NULL
              AND d.scheduled_at IS NOT NULL
              AND d.scheduled_at < now() - interval '5 minutes'
              AND a.at < d.scheduled_at
           THEN 'dispatched but the function never ran'
         WHEN a.at IS NULL AND d.scheduled_at IS NOT NULL
           THEN 'no acknowledgement recorded yet'
         ELSE '' END,
    a.at
  FROM cron.job j
  LEFT JOIN LATERAL (
    SELECT cr.scheduled_at
    FROM public.cron_runs cr
    WHERE cr.job_name = j.jobname::text
    ORDER BY cr.scheduled_at DESC
    LIMIT 1
  ) d ON true
  LEFT JOIN LATERAL (
    SELECT ca.at, ca.authorized
    FROM public.cron_acks ca
    WHERE ca.job_name = j.jobname::text
    ORDER BY ca.at DESC
    LIMIT 1
  ) a ON true;

  SELECT count(*) INTO v_rows FROM public.cron_health_snapshot;
  RETURN v_rows;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.cron_run_recorded(_job text, _fn text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE t timestamptz := clock_timestamp(); o text := 'completed'; s int := 200;
BEGIN
  IF _fn NOT IN ('capture_cron_health','sched_tick','escalate_stale_unread_replies','db_housekeeping_nightly') THEN RAISE EXCEPTION 'not allowed'; END IF;
  BEGIN EXECUTE format('SELECT public.%I()', _fn);
  EXCEPTION WHEN OTHERS THEN o := 'failed'; s := 500; RAISE WARNING '% failed: %', _job, sqlerrm; END;
  INSERT INTO public.cron_completions(run_token, job_name, fn, started_at, http_status, outcome)
  VALUES (gen_random_uuid(), _job, _fn, t, s, o);
END $fn$;
REVOKE ALL ON FUNCTION public.cron_run_recorded(text,text) FROM PUBLIC, anon, authenticated;

SELECT cron.schedule('db-housekeeping-nightly', '20 8 * * *', $j$SELECT public.cron_run_recorded('db-housekeeping-nightly','db_housekeeping_nightly');$j$);
