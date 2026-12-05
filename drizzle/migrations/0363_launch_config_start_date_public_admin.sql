DO $m$
DECLARE src text;
BEGIN
  src := pg_get_functiondef('public.admin_set_launch_config(text,text,text)'::regprocedure);
  IF position('start_date_public' in src) > 0 THEN RETURN; END IF;
  src := replace(src, E'''hanger_drops'',''est_full_day_pay'')', E'''hanger_drops'',''est_full_day_pay'',''start_date_public'')');
  src := replace(src, E'    WHEN ''est_full_day_pay'' THEN est_full_day_pay::text\n  END INTO old', E'    WHEN ''est_full_day_pay'' THEN est_full_day_pay::text\n    WHEN ''start_date_public'' THEN start_date_public::text\n  END INTO old');
  src := replace(src, E'  END CASE;\n  GET DIAGNOSTICS', E'    WHEN ''start_date_public'' THEN\n      IF _scope <> ''global'' OR _value NOT IN (''true'',''false'') THEN RAISE EXCEPTION ''invalid_value''; END IF;\n      UPDATE public.launch_config SET start_date_public = _value::boolean, updated_at = now(), updated_by = auth.uid() WHERE scope = _scope;\n  END CASE;\n  GET DIAGNOSTICS');
  IF (length(src) - length(replace(src,'start_date_public',''))) / length('start_date_public') < 4 THEN RAISE EXCEPTION 'patch did not apply'; END IF;
  EXECUTE src;
END $m$;