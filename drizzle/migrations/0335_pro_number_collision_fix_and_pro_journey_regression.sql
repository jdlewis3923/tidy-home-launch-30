-- Real Pro numbers skip any number already taken, and the counter catches up to the highest issued number.
CREATE OR REPLACE FUNCTION public.assign_pro_badge_identifiers()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE candidate text;
BEGIN
  IF NEW.verify_token IS NULL OR NEW.verify_token = '' THEN
    NEW.verify_token := encode(extensions.gen_random_bytes(16), 'hex');
  END IF;
  IF (NEW.pro_number IS NULL OR NEW.pro_number = '')
     AND NEW.current_stage IN ('contract_signed','oriented','active') THEN
    IF coalesce(NEW.is_test_row, false) THEN
      NEW.pro_number := 'TEST-' || upper(substr(replace(NEW.id::text,'-',''),1,4));
    ELSE
      candidate := NULLIF(NEW.pro_number_reserved,'');
      IF candidate IS NULL OR EXISTS (SELECT 1 FROM public.applicants WHERE pro_number = candidate AND id <> NEW.id) THEN
        LOOP
          candidate := 'TIDY-' || lpad(pg_catalog.nextval('public.pro_number_seq_v2'::regclass)::text, 4, '0');
          EXIT WHEN NOT EXISTS (SELECT 1 FROM public.applicants WHERE pro_number = candidate);
        END LOOP;
      END IF;
      NEW.pro_number := candidate;
    END IF;
    IF NEW.pro_since IS NULL THEN NEW.pro_since := CURRENT_DATE; END IF;
  END IF;
  RETURN NEW;
END;
$function$;

SELECT setval('public.pro_number_seq_v2', greatest(
  (SELECT coalesce(max(substr(pro_number,6)::int),0) FROM public.applicants WHERE pro_number ~ '^TIDY-[0-9]+$'), 1), true);

-- Rollback-only end-to-end Pro job regression: hire/insure -> assign -> lapsed-COI block -> on the way ->
-- 150 m GPS -> photo and checklist gates -> complete -> pay lock -> payout week. Retains nothing.
CREATE OR REPLACE FUNCTION public.pro_journey_regression()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE uid uuid; pro uuid:=gen_random_uuid(); app uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid(); vid uuid:=gen_random_uuid();
 d date; k text; checks jsonb:='{}'::jsonb; r jsonb:='{}'::jsonb; err text; pw uuid; cents int;
BEGIN
 IF NOT public.is_service_caller() AND NOT coalesce(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'admin only' USING ERRCODE='42501'; END IF;
 SELECT id INTO uid FROM auth.users ORDER BY created_at LIMIT 1;
 SELECT first_visit_date INTO d FROM launch_config WHERE scope='lawn';
 d := greatest(d, current_date+1); IF extract(isodow FROM d)=7 THEN d:=d+1; END IF;
 BEGIN
  INSERT INTO applicants(id,first_name,last_name,email,phone,zip,service,current_stage,contractor_id,is_test_row,preferred_language,tier,pro_number)
   VALUES(app,'Journey','Regression','journey-'||app||'@example.com','+13055550100','33156','lawn','active',pro,false,'en','tier_1_verified','REG-'||substr(app::text,1,8));
  INSERT INTO contractor_pipeline(applicant_id,stage,state,service,is_test,archived,coi_expiry_date,activated_at,probation_visits_remaining)
   VALUES(app,'active','open','lawn',false,false,current_date+365,now(),0);
  INSERT INTO contractor_insurance(applicant_id,contractor_id,carrier_name,policy_number,effective_date,expiration_date,verification_status,additional_insured_status)
   VALUES(app,pro,'Regression Mutual','REG-1',current_date-1,current_date+365,'verified','listed');
  IF NOT pipeline_pro_assignable(app) THEN RAISE EXCEPTION 'step1: insured active Pro not assignable'; END IF;
  IF NOT (SELECT can_work FROM pro_coi_state(pro)) THEN RAISE EXCEPTION 'step1: COI gate refuses verified Pro'; END IF;
  r:=r||'{"hired_and_insured":true}';
  INSERT INTO subscriptions(id,user_id,services,frequency,monthly_total_cents,status,stripe_status,stripe_subscription_id,is_test,is_sample)
   VALUES(sid,uid,ARRAY['lawn']::service_type[],'biweekly',8200,'active','active','sub_journey_'||sid,false,false);
  INSERT INTO visits(id,user_id,subscription_id,service,service_type,visit_date,status,assigned_pro_id,street,zip,customer_first_name,contractor_pay_cents,pro_loop_enabled,address_lat,address_lng,size_tier,is_sample)
   VALUES(vid,uid,sid,'lawn','lawn',d,'scheduled',pro,'1 Regression Way','33156','Member',4000,true,25.6500,-80.3000,1,false);
  IF (SELECT assigned_pro_id FROM visits WHERE id=vid) IS DISTINCT FROM pro THEN RAISE EXCEPTION 'step2: assignment dropped by guards'; END IF;
  IF (SELECT visit_pay_cents FROM visits WHERE id=vid) IS DISTINCT FROM 4000 THEN RAISE EXCEPTION 'step2: pay not resolved, got %',(SELECT visit_pay_cents FROM visits WHERE id=vid); END IF;
  r:=r||jsonb_build_object('assigned',true,'visit_date',d);
  UPDATE contractor_pipeline SET coi_expiry_date=current_date-1 WHERE applicant_id=app;
  BEGIN UPDATE visits SET assigned_pro_id=NULL WHERE id=vid; UPDATE visits SET assigned_pro_id=pro WHERE id=vid; err:='none';
  EXCEPTION WHEN others THEN err:=SQLERRM; END;
  IF err NOT LIKE '%insurance%' AND (SELECT assigned_pro_id FROM visits WHERE id=vid) IS NOT NULL THEN RAISE EXCEPTION 'step2b: lapsed Pro was assigned (%)',err; END IF;
  UPDATE contractor_pipeline SET coi_expiry_date=current_date+365 WHERE applicant_id=app;
  UPDATE visits SET assigned_pro_id=pro WHERE id=vid;
  r:=r||'{"lapsed_insurance_blocked":true}';
  UPDATE visits SET on_my_way_at=now(),status='on_the_way' WHERE id=vid;
  BEGIN UPDATE visits SET check_in_at=now(),check_in_lat=25.6545,check_in_lng=-80.3000,status='in_progress' WHERE id=vid; err:='none';
  EXCEPTION WHEN others THEN err:=SQLERRM; END;
  IF err NOT LIKE 'outside_150m%' THEN RAISE EXCEPTION 'step3: far check-in not refused (%)',err; END IF;
  UPDATE visits SET check_in_at=now(),check_in_lat=25.6502,check_in_lng=-80.3001,status='in_progress' WHERE id=vid;
  r:=r||'{"gps_150m_enforced":true,"checked_in":true}';
  BEGIN UPDATE visits SET status='complete',completed_at=now(),check_out_at=now(),check_out_lat=25.6501,check_out_lng=-80.3000 WHERE id=vid; err:='none';
  EXCEPTION WHEN others THEN err:=SQLERRM; END;
  IF err NOT LIKE '%photos_required%' THEN RAISE EXCEPTION 'step4: close without photos not refused (%)',err; END IF;
  INSERT INTO visit_photos(visit_id,pro_id,kind,storage_path) VALUES(vid,pro,'before','regression/b1'),(vid,pro,'after','regression/a1');
  BEGIN UPDATE visits SET status='complete',completed_at=now(),check_out_at=now(),check_out_lat=25.6501,check_out_lng=-80.3000 WHERE id=vid; err:='none';
  EXCEPTION WHEN others THEN err:=SQLERRM; END;
  IF err NOT LIKE 'service_checklist_required%' THEN RAISE EXCEPTION 'step4: close without checklist not refused (%)',err; END IF;
  r:=r||'{"photos_required":true,"checklist_required":true}';
  FOREACH k IN ARRAY pro_required_check_keys('lawn',NULL) LOOP checks:=checks||jsonb_build_object(k,true); END LOOP;
  INSERT INTO pro_visit_checks(visit_id,pro_id,checks) VALUES(vid,pro,checks);
  UPDATE visits SET status='complete',completed_at=now(),check_out_at=now(),check_out_lat=25.6501,check_out_lng=-80.3000 WHERE id=vid;
  IF (SELECT status::text FROM visits WHERE id=vid)<>'complete' THEN RAISE EXCEPTION 'step5: not complete'; END IF;
  cents:=(SELECT visit_pay_cents FROM visits WHERE id=vid);
  UPDATE visits SET contractor_pay_cents=1, visit_pay_cents=1 WHERE id=vid;
  IF (SELECT visit_pay_cents FROM visits WHERE id=vid)<>cents THEN RAISE EXCEPTION 'step5: pay changed after completion'; END IF;
  r:=r||jsonb_build_object('completed',true,'pay_locked_cents',cents,'checklist_keys',jsonb_array_length(jsonb_path_query_array(checks,'$.keyvalue()')));
  pw:=credit_payout_week(pro,(d::timestamp AT TIME ZONE 'America/New_York'),cents);
  IF (SELECT visit_pay_cents FROM payout_weeks WHERE id=pw)<>cents OR (SELECT extract(isodow FROM payout_date) FROM payout_weeks WHERE id=pw)<>5 THEN RAISE EXCEPTION 'step6: payout week wrong'; END IF;
  r:=r||jsonb_build_object('payout_week_credited',cents,'payout_date',(SELECT payout_date FROM payout_weeks WHERE id=pw));
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE=r::text;
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN r:=SQLERRM::jsonb;
 END;
 IF EXISTS(SELECT 1 FROM visits WHERE id=vid) OR EXISTS(SELECT 1 FROM applicants WHERE id=app) OR EXISTS(SELECT 1 FROM subscriptions WHERE id=sid) OR EXISTS(SELECT 1 FROM payout_weeks WHERE pro_id=pro) THEN RAISE EXCEPTION 'fixture leaked'; END IF;
 RETURN r||jsonb_build_object('passed',true,'rows_retained',0);
END $fn$;
REVOKE ALL ON FUNCTION public.pro_journey_regression() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.pro_journey_regression() TO authenticated, service_role;