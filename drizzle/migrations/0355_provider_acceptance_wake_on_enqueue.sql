-- lovable-cron-fallback-reviewed: wake isolated queued runs and self-unschedule after drain
CREATE OR REPLACE FUNCTION public.ensure_provider_acceptance_worker() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  PERFORM cron.schedule('provider-acceptance-worker', '* * * * *', $cmd$SELECT public.cron_http_post('provider-acceptance-worker', 'jobber-sync', '{"action":"audit_acceptance_worker"}'::jsonb);$cmd$);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
REVOKE ALL ON FUNCTION public.ensure_provider_acceptance_worker() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_provider_acceptance_worker() TO service_role;
CREATE OR REPLACE FUNCTION public.finish_provider_acceptance_worker() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_catalog AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.provider_acceptance_runs WHERE status IN ('queued','running','waiting'))
     AND EXISTS (SELECT 1 FROM public.provider_acceptance_runs WHERE status = 'complete') THEN
    PERFORM cron.unschedule('provider-acceptance-worker');
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.finish_provider_acceptance_worker() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_provider_acceptance_worker() TO service_role;