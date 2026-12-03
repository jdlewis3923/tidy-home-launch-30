DO $patch$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.pro_journey_regression()'::regprocedure);
  d := replace(d, $$IF NOT (SELECT can_work FROM pro_coi_state(pro)) THEN RAISE EXCEPTION 'step1: COI gate refuses verified Pro'; END IF;$$,
   $$IF coalesce((SELECT can_work FROM pro_coi_state(pro)),false) THEN RAISE EXCEPTION 'step1: unverified uploaded COI allowed work'; END IF;
  UPDATE contractor_insurance SET verification_status='verified',verified_at=now() WHERE applicant_id=app;
  IF NOT (SELECT can_work FROM pro_coi_state(pro)) THEN RAISE EXCEPTION 'step1: COI gate refuses verified Pro'; END IF;
  r:=r||'{"unverified_coi_blocked":true}';$$);
  IF d NOT LIKE '%unverified_coi_blocked%' THEN RAISE EXCEPTION 'patch did not apply'; END IF;
  EXECUTE d;
END $patch$;