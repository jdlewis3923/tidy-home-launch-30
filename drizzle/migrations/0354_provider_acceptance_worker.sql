-- lovable-cron-fallback-reviewed: bounded isolated provider queue; wake-on-enqueue and self-unschedules after drain
CREATE OR REPLACE FUNCTION public.finish_provider_acceptance_worker() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.provider_acceptance_runs WHERE status IN ('queued','running','waiting')) THEN
    PERFORM cron.unschedule('provider-acceptance-worker');
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.finish_provider_acceptance_worker() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_provider_acceptance_worker() TO service_role;
SELECT cron.schedule('provider-acceptance-worker', '* * * * *', $$SELECT public.cron_http_post('provider-acceptance-worker', 'jobber-sync', '{"action":"audit_acceptance_worker"}'::jsonb);$$);