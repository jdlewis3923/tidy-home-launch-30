-- Owner-approved retention update (Dec 21): shorten only operational-history retention.
-- All deletes remain batched and capped at ten batches per table per night.

CREATE OR REPLACE FUNCTION public.kpi_snapshots_prune()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE n integer;
BEGIN
  IF NOT public.is_service_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
  DELETE FROM public.kpi_snapshots WHERE id IN (
    SELECT id FROM public.kpi_snapshots
    WHERE computed_at < now() - interval '7 days'
    ORDER BY computed_at LIMIT 5000);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $fn$;
REVOKE ALL ON FUNCTION public.kpi_snapshots_prune() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kpi_snapshots_prune() TO service_role;

CREATE OR REPLACE FUNCTION public.db_housekeeping_nightly()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  n integer;
  i integer;
  kpi integer := 0;
  runs integer := 0;
  acks integer := 0;
  completions integer := 0;
  ops_runs integer := 0;
  logs integer := 0;
  webhooks integer := 0;
  admin_alert_count integer := 0;
  kpi_alert_count integer := 0;
  exception_count integer := 0;
  http_responses integer := 0;
  refresh_tokens integer := 0;
BEGIN
  IF NOT public.is_service_caller() THEN RAISE EXCEPTION 'not authorized'; END IF;

  FOR i IN 1..10 LOOP
    n := public.kpi_snapshots_prune();
    kpi := kpi + n;
    EXIT WHEN n < 5000;
  END LOOP;

  FOR i IN 1..10 LOOP
    DELETE FROM public.cron_runs WHERE id IN (
      SELECT id FROM public.cron_runs
      WHERE scheduled_at < now() - interval '3 days'
      ORDER BY scheduled_at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT;
    runs := runs + n;
    EXIT WHEN n < 2000;
  END LOOP;

  FOR i IN 1..10 LOOP
    DELETE FROM public.cron_acks WHERE id IN (
      SELECT id FROM public.cron_acks
      WHERE at < now() - interval '3 days'
      ORDER BY at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT;
    acks := acks + n;
    EXIT WHEN n < 2000;
  END LOOP;

  FOR i IN 1..10 LOOP
    DELETE FROM public.cron_completions WHERE run_token IN (
      SELECT run_token FROM public.cron_completions
      WHERE started_at < now() - interval '3 days'
      ORDER BY started_at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT;
    completions := completions + n;
    EXIT WHEN n < 2000;
  END LOOP;

  -- Only known-completed integration outcomes expire; errors and unknown/pending states remain.
  FOR i IN 1..10 LOOP
    DELETE FROM public.integration_logs WHERE id IN (
      SELECT id FROM public.integration_logs
      WHERE created_at < now() - interval '14 days'
        AND status IN ('success', 'warning')
        AND error_message IS NULL
      ORDER BY created_at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT;
    logs := logs + n;
    EXIT WHEN n < 2000;
  END LOOP;

  -- Failed and unprocessed Jobber webhook evidence is never expired.
  FOR i IN 1..10 LOOP
    DELETE FROM public.jobber_webhook_log WHERE id IN (
      SELECT id FROM public.jobber_webhook_log
      WHERE created_at < now() - interval '14 days'
        AND processed_at IS NOT NULL
        AND error_message IS NULL
      ORDER BY created_at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT;
    webhooks := webhooks + n;
    EXIT WHEN n < 2000;
  END LOOP;

  FOR i IN 1..10 LOOP
    DELETE FROM public.admin_alerts WHERE id IN (
      SELECT id FROM public.admin_alerts
      WHERE resolved_at IS NOT NULL AND resolved_at < now() - interval '14 days'
      ORDER BY resolved_at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT;
    admin_alert_count := admin_alert_count + n;
    EXIT WHEN n < 2000;
  END LOOP;

  FOR i IN 1..10 LOOP
    DELETE FROM public.kpi_alerts WHERE id IN (
      SELECT id FROM public.kpi_alerts
      WHERE resolved_at IS NOT NULL AND resolved_at < now() - interval '14 days'
      ORDER BY resolved_at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT;
    kpi_alert_count := kpi_alert_count + n;
    EXIT WHEN n < 2000;
  END LOOP;

  -- Expire resolved exceptions before their runs, so no open exception is lost by cascade.
  FOR i IN 1..10 LOOP
    DELETE FROM public.ops_agent_exceptions WHERE id IN (
      SELECT id FROM public.ops_agent_exceptions
      WHERE resolved_at IS NOT NULL AND resolved_at < now() - interval '14 days'
      ORDER BY resolved_at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT;
    exception_count := exception_count + n;
    EXIT WHEN n < 2000;
  END LOOP;

  FOR i IN 1..10 LOOP
    DELETE FROM public.ops_agent_runs WHERE id IN (
      SELECT r.id FROM public.ops_agent_runs r
      WHERE r.started_at < now() - interval '7 days'
        AND NOT EXISTS (
          SELECT 1 FROM public.ops_agent_exceptions e WHERE e.run_id = r.id)
      ORDER BY r.started_at LIMIT 2000);
    GET DIAGNOSTICS n = ROW_COUNT;
    ops_runs := ops_runs + n;
    EXIT WHEN n < 2000;
  END LOOP;

  FOR i IN 1..10 LOOP
    DELETE FROM net._http_response WHERE id IN (
      SELECT id FROM net._http_response
      WHERE created < now() - interval '1 day'
      ORDER BY created LIMIT 1000);
    GET DIAGNOSTICS n = ROW_COUNT;
    http_responses := http_responses + n;
    EXIT WHEN n < 1000;
  END LOOP;

  FOR i IN 1..10 LOOP
    DELETE FROM auth.refresh_tokens WHERE id IN (
      SELECT id FROM auth.refresh_tokens
      WHERE revoked IS TRUE AND updated_at < now() - interval '7 days'
      ORDER BY updated_at LIMIT 1000);
    GET DIAGNOSTICS n = ROW_COUNT;
    refresh_tokens := refresh_tokens + n;
    EXIT WHEN n < 1000;
  END LOOP;

  RETURN jsonb_build_object(
    'kpi_snapshots', kpi,
    'cron_runs', runs,
    'cron_acks', acks,
    'cron_completions', completions,
    'ops_agent_runs', ops_runs,
    'integration_logs', logs,
    'jobber_webhook_log', webhooks,
    'admin_alerts', admin_alert_count,
    'kpi_alerts', kpi_alert_count,
    'ops_agent_exceptions', exception_count,
    'net_http_response', http_responses,
    'auth_refresh_tokens', refresh_tokens);
END $fn$;
REVOKE ALL ON FUNCTION public.db_housekeeping_nightly() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.db_housekeeping_nightly() TO service_role;