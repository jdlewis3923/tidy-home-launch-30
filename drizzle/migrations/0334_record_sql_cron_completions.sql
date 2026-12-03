CREATE OR REPLACE FUNCTION public.cron_run_recorded(_job text, _fn text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t timestamptz := clock_timestamp(); o text := 'completed'; s int := 200;
BEGIN
  IF _fn NOT IN ('capture_cron_health','sched_tick','escalate_stale_unread_replies') THEN RAISE EXCEPTION 'not allowed'; END IF;
  BEGIN EXECUTE format('SELECT public.%I()', _fn);
  EXCEPTION WHEN OTHERS THEN o := 'failed'; s := 500; RAISE WARNING '% failed: %', _job, sqlerrm; END;
  INSERT INTO public.cron_completions(run_token, job_name, fn, started_at, http_status, outcome)
  VALUES (gen_random_uuid(), _job, _fn, t, s, o);
END $$;
REVOKE ALL ON FUNCTION public.cron_run_recorded(text,text) FROM PUBLIC, anon, authenticated;
SELECT cron.schedule('cron-health-snapshot', '7 * * * *', $j$SELECT public.cron_run_recorded('cron-health-snapshot','capture_cron_health');$j$);
SELECT cron.schedule('schedule-tick-hourly', '40 * * * *', $j$SELECT public.cron_run_recorded('schedule-tick-hourly','sched_tick');$j$);
SELECT cron.schedule('escalate-stale-unread-replies', '5 * * * *', $j$SELECT public.cron_run_recorded('escalate-stale-unread-replies','escalate_stale_unread_replies');$j$);