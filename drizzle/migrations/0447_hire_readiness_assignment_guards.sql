ALTER TABLE public.applicants
  ALTER COLUMN available_minutes_week SET DEFAULT 0,
  ALTER COLUMN badge_status SET DEFAULT 'not_issued';

CREATE OR REPLACE FUNCTION public.ensure_hire_readiness(
  _connecteam_user_id bigint,
  _first_name text,
  _last_name text,
  _email text,
  _phone text,
  _service text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _applicant uuid;
  _email_norm text := lower(trim(coalesce(_email, '')));
  _digits text := regexp_replace(coalesce(_phone, ''), '\D', '', 'g');
  _phone_norm text := CASE WHEN length(_digits) >= 10 THEN '+1' || right(_digits, 10) ELSE NULL END;
  _service_norm text := CASE
    WHEN _service IN ('car', 'car_care', 'detailing') THEN 'car_care'
    WHEN _service = 'lawn' THEN 'lawn'
    ELSE 'cleaning'
  END;
BEGIN
  IF _email_norm = '' OR _phone_norm IS NULL THEN
    RAISE EXCEPTION 'readiness_contact_invalid';
  END IF;

  SELECT a.id INTO _applicant
  FROM public.applicants a
  WHERE NOT a.is_test_row
    AND (
      right(regexp_replace(coalesce(a.phone, ''), '\D', '', 'g'), 10) = right(_digits, 10)
      OR lower(trim(a.email)) = _email_norm
    )
  ORDER BY a.created_at, a.id
  LIMIT 1;

  IF _applicant IS NULL THEN
    INSERT INTO public.applicants(
      first_name, last_name, email, phone, service, source,
      available_minutes_week, badge_status, signing_day_active_at
    ) VALUES (
      trim(coalesce(_first_name, '')), trim(coalesce(_last_name, '')),
      _email_norm, _phone_norm, _service_norm, 'other',
      0, 'not_issued', now()
    )
    RETURNING id INTO _applicant;
  END IF;

  PERFORM set_config('tidy.pipeline_move', 'on', true);
  UPDATE public.contractor_pipeline
  SET archived = true,
      archived_at = now(),
      archive_reason = 'Readiness record for website/Connecteam hire — no automated candidate messages'
  WHERE applicant_id = _applicant
    AND NOT archived;

  UPDATE public.pro_pay_profiles
  SET applicant_id = _applicant
  WHERE connecteam_user_id = _connecteam_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'pay_profile_missing';
  END IF;

  RETURN _applicant;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.ensure_hire_readiness(bigint,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_hire_readiness(bigint,text,text,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.assign_jobber_visit_pro(_visit uuid, _override bigint DEFAULT NULL::bigint)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v public.jobber_visits; chosen bigint;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('jobber-pro-assignment',0));
  SELECT * INTO v FROM public.jobber_visits WHERE id=_visit FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'visit not found'; END IF;
  IF v.is_test THEN chosen:=31157330;
  ELSE
    SELECT p.connecteam_user_id INTO chosen
    FROM public.jobber_service_pro_pool p
    JOIN public.pro_pay_profiles pp ON pp.connecteam_user_id=p.connecteam_user_id
    JOIN public.applicants readiness ON readiness.id=pp.applicant_id
      AND NOT readiness.is_test_row
      AND NULLIF(readiness.gate_confirmations->>'owner_ready_at','') IS NOT NULL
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
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.assign_jobber_visit_pro(uuid,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_jobber_visit_pro(uuid,bigint) TO service_role;