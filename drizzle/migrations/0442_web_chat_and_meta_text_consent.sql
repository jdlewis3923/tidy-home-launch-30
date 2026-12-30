ALTER TABLE public.user_consents
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS source text,
  ADD COLUMN IF NOT EXISTS lang text,
  ADD COLUMN IF NOT EXISTS context jsonb,
  ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS user_consents_phone_idx ON public.user_consents (phone) WHERE phone IS NOT NULL;

-- Records a Meta form lead's explicit yes to texts. STOP always wins; safe to run twice for the same lead.
CREATE OR REPLACE FUNCTION public.meta_lead_record_consent(_lead uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public', 'pg_temp' AS $$
DECLARE l public.leads; granted_at timestamptz;
BEGIN
  IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO l FROM public.leads WHERE id = _lead AND source = 'meta_lead_form' FOR UPDATE;
  IF l.id IS NULL OR (l.details -> 'text_consent') IS DISTINCT FROM 'true'::jsonb THEN RETURN false; END IF;
  IF (l.details #>> '{pipeline,status}') = 'opted_out'
     OR EXISTS (SELECT 1 FROM public.contacts c WHERE c.phone = l.phone AND c.sms_stopped) THEN RETURN false; END IF;
  UPDATE public.leads SET sms_consent = true WHERE id = l.id AND NOT sms_consent;
  IF EXISTS (SELECT 1 FROM public.user_consents u WHERE u.source = 'meta_lead_form' AND u.phone = l.phone AND u.context ->> 'lead_id' = l.id::text) THEN RETURN true; END IF;
  BEGIN granted_at := (l.details ->> 'created_time')::timestamptz; EXCEPTION WHEN OTHERS THEN granted_at := NULL; END;
  INSERT INTO public.user_consents (kind, version, wording, granted, phone, source, lang, is_test, context, created_at)
  VALUES ('sms', 'meta_lead_form',
    coalesce(nullif(l.details ->> 'consent_text', ''), 'Meta lead form answer: yes to text messages. The form did not send its exact wording.'),
    true, l.phone, 'meta_lead_form', l.lang, coalesce((l.details ->> 'is_test')::boolean, false),
    jsonb_build_object('lead_id', l.id, 'form_name', l.details ->> 'form_name', 'ad_name', l.details ->> 'ad_name', 'contact_choice', l.details ->> 'contact_choice', 'created_time', l.details ->> 'created_time', 'wording_received', nullif(l.details ->> 'consent_text', '') IS NOT NULL),
    coalesce(granted_at, l.created_at));
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.meta_lead_record_consent(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meta_lead_record_consent(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.meta_lead_save(_lead_id text, _first text, _last text, _phone text, _zip text, _lang text, _details jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE lid uuid; cid uuid;
BEGIN
IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended('meta-lead:'||_lead_id,0));
SELECT id INTO lid FROM leads WHERE external_lead_id=_lead_id;
IF lid IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'duplicate',true); END IF;
INSERT INTO leads(first_name,last_name,email,phone,zip,source,sms_consent,external_lead_id,lang,details) VALUES(_first,_last,NULL,_phone,_zip,'meta_lead_form',false,_lead_id,_lang,_details) RETURNING id INTO lid;
SELECT id INTO cid FROM contacts WHERE phone=_phone;
IF cid IS NULL THEN INSERT INTO contacts(first_name,last_name,phone,zip,lang,source,sms_service,sms_marketing,email_marketing) VALUES(_first,_last,_phone,_zip,_lang,'meta_lead_form',false,false,false) RETURNING id INTO cid;
ELSE UPDATE contacts SET first_name=_first,last_name=_last,zip=coalesce(_zip,zip),lang=_lang,updated_at=now() WHERE id=cid; END IF;
-- An explicit yes on the form is text permission; a number that replied STOP stays blocked.
PERFORM public.meta_lead_record_consent(lid);
INSERT INTO admin_alerts(alert_type,title,body,level,category,tier,dedupe_key,context,action_url) VALUES('meta_lead','New Meta lead: '||concat_ws(' ',_first,_last)||' · '||_phone||' · '||coalesce(_zip,'ZIP not supplied')||' · '||coalesce(nullif(_details->>'services_answer',''),'Services not supplied'),'Meta lead form: '||coalesce(_details->>'form_name',''),'action','acquisition','digest','meta_lead:'||_lead_id,jsonb_build_object('lead_id',lid,'contact_id',cid),'/admin/leads');
RETURN jsonb_build_object('ok',true,'duplicate',false);
END $function$;