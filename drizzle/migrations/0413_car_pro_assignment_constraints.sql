ALTER TABLE public.jobber_service_pro_pool ADD COLUMN IF NOT EXISTS service_days integer[] NOT NULL DEFAULT '{}', ADD COLUMN IF NOT EXISTS zip_codes text[] NOT NULL DEFAULT '{}', ADD COLUMN IF NOT EXISTS assignment_blockers text[] NOT NULL DEFAULT '{}';
CREATE OR REPLACE FUNCTION public.assign_jobber_visit_pro(_visit uuid, _override bigint DEFAULT NULL::bigint)
 RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v public.jobber_visits; chosen bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('jobber-pro-assignment',0));
 SELECT * INTO v FROM public.jobber_visits WHERE id=_visit FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'visit not found'; END IF;
 IF v.is_test THEN chosen:=31157330;
 ELSE
 SELECT p.connecteam_user_id INTO chosen FROM public.jobber_service_pro_pool p
 JOIN public.pro_pay_profiles pp ON pp.connecteam_user_id=p.connecteam_user_id
 WHERE p.active AND p.service_line=v.service_line
 AND cardinality(p.assignment_blockers)=0
 AND (cardinality(p.service_days)=0 OR extract(dow FROM v.start_at AT TIME ZONE 'America/New_York')::integer=ANY(p.service_days))
 AND (cardinality(p.zip_codes)=0 OR left(v.raw#>>'{property,address,postalCode}',5)=ANY(p.zip_codes))
 AND pp.paperwork_complete
 AND (pp.coi_expires_at IS NULL OR pp.coi_expires_at>v.start_at)
 AND NOT EXISTS(SELECT 1 FROM public.jobber_visits b WHERE b.id<>v.id AND b.deleted_at IS NULL AND b.connecteam_user_id=p.connecteam_user_id AND b.start_at<greatest(v.end_at,v.start_at+interval '1 minute') AND greatest(b.end_at,b.start_at+interval '1 minute')>v.start_at)
 ORDER BY p.priority,p.id LIMIT 1;
 END IF;
 UPDATE public.jobber_visits SET connecteam_user_id=chosen WHERE id=_visit;
 RETURN chosen;
END $function$;