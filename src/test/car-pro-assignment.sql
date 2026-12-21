-- Rollback-only regression: no real visits, assignments or messages persist.
DO $test$
DECLARE v uuid; chosen bigint; blocker text;
BEGIN
 BEGIN
  INSERT INTO public.jobber_visits(jobber_visit_id, service_line, start_at, end_at, raw, is_test)
  VALUES('agent-car-pool-' || gen_random_uuid(), 'detailing', '2027-01-16T14:00:00Z','2027-01-16T15:00:00Z','{"property":{"address":{"postalCode":"33156"}}}', false) RETURNING id INTO v;
  UPDATE public.pro_pay_profiles SET paperwork_complete=true WHERE connecteam_user_id=31672075;
  FOREACH blocker IN ARRAY ARRAY['Checkr Essential + MVR clearance required','W-9 resubmission required'] LOOP
   UPDATE public.jobber_service_pro_pool SET assignment_blockers=ARRAY[blocker] WHERE connecteam_user_id=31672075;
   chosen := public.assign_jobber_visit_pro(v);
   IF chosen IS NOT NULL THEN RAISE EXCEPTION 'a compliance blocker allowed assignment'; END IF;
  END LOOP;
  UPDATE public.jobber_service_pro_pool SET assignment_blockers='{}' WHERE connecteam_user_id=31672075;
  UPDATE public.jobber_visits SET start_at='2027-01-18T14:00:00Z',end_at='2027-01-18T15:00:00Z' WHERE id=v;
  IF public.assign_jobber_visit_pro(v) IS NOT NULL THEN RAISE EXCEPTION 'Monday allowed assignment'; END IF;
  UPDATE public.jobber_visits SET start_at='2027-01-16T14:00:00Z',end_at='2027-01-16T15:00:00Z',raw='{"property":{"address":{"postalCode":"33157"}}}' WHERE id=v;
  IF public.assign_jobber_visit_pro(v) IS NOT NULL THEN RAISE EXCEPTION 'outside ZIP allowed assignment'; END IF;
  UPDATE public.jobber_visits SET raw='{}' WHERE id=v;
  IF public.assign_jobber_visit_pro(v) IS NOT NULL THEN RAISE EXCEPTION 'missing ZIP allowed assignment'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='passed; roll back test rows';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
END $test$;
