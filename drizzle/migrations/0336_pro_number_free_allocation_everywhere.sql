CREATE OR REPLACE FUNCTION public.next_free_pro_number(_reserved text, _self uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $f$
DECLARE candidate text := nullif(_reserved,'');
BEGIN
  IF candidate IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.applicants WHERE pro_number=candidate AND id IS DISTINCT FROM _self) THEN RETURN candidate; END IF;
  LOOP
    candidate := 'TIDY-' || lpad(pg_catalog.nextval('public.pro_number_seq_v2'::regclass)::text, 4, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.applicants WHERE pro_number=candidate);
  END LOOP;
  RETURN candidate;
END $f$;
REVOKE ALL ON FUNCTION public.next_free_pro_number(text, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.next_free_pro_number(text, uuid) TO service_role;

DO $patch$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.signing_day_allocate_number(uuid)'::regprocedure);
  d := replace(d, $$coalesce(nullif(a.pro_number_reserved,''),'TIDY-'||lpad(nextval('public.pro_number_seq_v2')::text,4,'0'))$$, $$public.next_free_pro_number(a.pro_number_reserved,_id)$$);
  IF d LIKE '%pro_number_seq_v2%' THEN RAISE EXCEPTION 'signing_day_allocate_number patch did not apply'; END IF;
  EXECUTE d;
  d := pg_get_functiondef('public.contract_post_sign(uuid)'::regprocedure);
  d := replace(d, $$coalesce(nullif(a.pro_number_reserved,''),'TIDY-'||lpad(nextval('public.pro_number_seq_v2')::text,4,'0'))$$, $$public.next_free_pro_number(a.pro_number_reserved,_applicant)$$);
  IF d LIKE '%pro_number_seq_v2%' THEN RAISE EXCEPTION 'contract_post_sign patch did not apply'; END IF;
  EXECUTE d;
  d := pg_get_functiondef('public.pro_journey_regression()'::regprocedure);
  d := replace(d, $$INSERT INTO contractor_pipeline(applicant_id,stage,state,service,is_test,archived,coi_expiry_date,activated_at,probation_visits_remaining)
   VALUES(app,'active','open','lawn',false,false,current_date+365,now(),0);$$,
   $$PERFORM set_config('tidy.pipeline_move','on',true);
  UPDATE contractor_pipeline SET stage='active',state='open',service='lawn',is_test=false,archived=false,proof_approved_at=now(),coi_expiry_date=current_date+365,activated_at=now(),probation_visits_remaining=0 WHERE applicant_id=app;
  PERFORM set_config('tidy.pipeline_move','',true);
  IF NOT FOUND THEN RAISE EXCEPTION 'step1: application did not open a pipeline record'; END IF;$$);
  IF d NOT LIKE '%tidy.pipeline_move%' THEN RAISE EXCEPTION 'regression patch did not apply'; END IF;
  d := replace(d, $$UPDATE contractor_pipeline SET coi_expiry_date=current_date-1 WHERE applicant_id=app;$$, $$PERFORM set_config('tidy.pipeline_move','on',true); UPDATE contractor_pipeline SET coi_expiry_date=current_date-1 WHERE applicant_id=app;$$);
  d := replace(d, $$UPDATE contractor_pipeline SET coi_expiry_date=current_date+365 WHERE applicant_id=app;$$, $$UPDATE contractor_pipeline SET coi_expiry_date=current_date+365 WHERE applicant_id=app; PERFORM set_config('tidy.pipeline_move','',true);$$);
  EXECUTE d;
END $patch$;