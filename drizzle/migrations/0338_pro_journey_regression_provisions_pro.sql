DO $patch$ DECLARE d text; BEGIN
 d := pg_get_functiondef('public.pro_journey_regression()'::regprocedure);
 d := replace(d, $$  PERFORM set_config('tidy.pipeline_move','on',true);
  UPDATE contractor_pipeline SET stage='active'$$, $$  IF (SELECT contractor_id IS NOT NULL OR current_stage<>'applied' FROM applicants WHERE id=app) THEN RAISE EXCEPTION 'step1: new application self-granted Pro access'; END IF;
  UPDATE applicants SET contractor_id=pro, current_stage='active' WHERE id=app;
  r:=r||'{"application_starts_unprivileged":true,"provisioned":true}';
  PERFORM set_config('tidy.pipeline_move','on',true);
  UPDATE contractor_pipeline SET stage='active'$$);
 IF d NOT LIKE '%application_starts_unprivileged%' THEN RAISE EXCEPTION 'patch did not apply'; END IF;
 EXECUTE d; END $patch$;