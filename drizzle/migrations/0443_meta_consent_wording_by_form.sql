-- Per-form consent wording, keyed by form name (admin-only setting). 'unknown' until the form's real text is supplied.
INSERT INTO public.app_settings (key, value) VALUES ('meta_form_consent_text', jsonb_build_object(
  'Tidy - Como prefieres tu precio - ES', 'unknown',
  'Tidy - Precio por texto - ES', 'unknown',
  'Tidy - Recibe tu precio - ES', 'unknown')) ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.meta_lead_record_consent(_lead uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE l public.leads; granted_at timestamptz; sent text; known text;
BEGIN
  IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO l FROM public.leads WHERE id = _lead AND source = 'meta_lead_form' FOR UPDATE;
  IF l.id IS NULL OR (l.details -> 'text_consent') IS DISTINCT FROM 'true'::jsonb THEN RETURN false; END IF;
  IF (l.details #>> '{pipeline,status}') = 'opted_out'
     OR EXISTS (SELECT 1 FROM public.contacts c WHERE c.phone = l.phone AND c.sms_stopped) THEN RETURN false; END IF;
  UPDATE public.leads SET sms_consent = true WHERE id = l.id AND NOT sms_consent;
  IF EXISTS (SELECT 1 FROM public.user_consents u WHERE u.source = 'meta_lead_form' AND u.phone = l.phone AND u.context ->> 'lead_id' = l.id::text) THEN RETURN true; END IF;
  BEGIN granted_at := (l.details ->> 'created_time')::timestamptz; EXCEPTION WHEN OTHERS THEN granted_at := NULL; END;
  -- Wording: what the form sent, else the saved text for this form, else 'unknown'. Never invented.
  sent := nullif(btrim(l.details ->> 'consent_text'), '');
  SELECT nullif(nullif(btrim(s.value ->> (l.details ->> 'form_name')), ''), 'unknown') INTO known FROM public.app_settings s WHERE s.key = 'meta_form_consent_text';
  INSERT INTO public.user_consents (kind, version, wording, granted, phone, source, lang, is_test, context, created_at)
  VALUES ('sms', 'meta_lead_form', coalesce(sent, known, 'unknown'),
    true, l.phone, 'meta_lead_form', l.lang, coalesce((l.details ->> 'is_test')::boolean, false),
    jsonb_build_object('lead_id', l.id, 'form_name', l.details ->> 'form_name', 'ad_name', l.details ->> 'ad_name', 'contact_choice', l.details ->> 'contact_choice', 'created_time', l.details ->> 'created_time', 'wording_received', sent IS NOT NULL,
      'wording_source', CASE WHEN sent IS NOT NULL THEN 'payload' WHEN known IS NOT NULL THEN 'saved_form_text' ELSE 'unknown' END),
    coalesce(granted_at, l.created_at));
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.meta_lead_record_consent(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meta_lead_record_consent(uuid) TO service_role;