CREATE OR REPLACE FUNCTION public.meta_lead_save(_lead_id text,_first text,_last text,_phone text,_zip text,_lang text,_details jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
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
INSERT INTO admin_alerts(alert_type,title,body,level,category,tier,dedupe_key,context,action_url) VALUES('meta_lead','New Meta lead: '||concat_ws(' ',_first,_last)||' · '||_phone||' · '||coalesce(_zip,'ZIP not supplied')||' · '||coalesce(nullif(_details->>'services_answer',''),'Services not supplied'),'Meta lead form: '||coalesce(_details->>'form_name',''),'action','acquisition','digest','meta_lead:'||_lead_id,jsonb_build_object('lead_id',lid,'contact_id',cid),'/admin/leads');
RETURN jsonb_build_object('ok',true,'duplicate',false);
END $$;
REVOKE ALL ON FUNCTION public.meta_lead_save(text,text,text,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.meta_lead_save(text,text,text,text,text,text,jsonb) TO service_role;