ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS photo_sharing_consent boolean NOT NULL DEFAULT false;
ALTER TABLE public.user_consents DROP CONSTRAINT user_consents_kind_check;
ALTER TABLE public.user_consents ADD CONSTRAINT user_consents_kind_check CHECK (kind IN ('terms','sms','photo_sharing'));
CREATE OR REPLACE FUNCTION public.set_photo_sharing_consent(_granted boolean, _language text DEFAULT 'en') RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
 IF _granted IS NULL OR _language NOT IN ('en','es') THEN RAISE EXCEPTION 'invalid_consent'; END IF;
 UPDATE public.profiles SET photo_sharing_consent=_granted, updated_at=now() WHERE user_id=uid;
 IF NOT FOUND THEN RAISE EXCEPTION 'profile_not_found'; END IF;
 INSERT INTO public.user_consents(user_id,kind,version,wording,granted) VALUES(uid,'photo_sharing','2026-12-04',CASE WHEN _language='es' THEN 'Permito que Tidy comparta fotos de antes y después de mis visitas en Google, sin rostros, números de casa, placas ni otros datos identificativos. Opcional; puedo retirar mi permiso en mi cuenta.' ELSE 'I allow Tidy to share before-and-after visit photos on Google, without faces, house numbers, plates or other identifying details. Optional; I can withdraw permission in my account.' END,_granted);
 RETURN _granted;
END $$;
REVOKE ALL ON FUNCTION public.set_photo_sharing_consent(boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_photo_sharing_consent(boolean,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.member_guide_accepted(_user uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO public AS $$ SELECT EXISTS(SELECT 1 FROM public.member_guide_acceptances WHERE user_id=_user AND version='2026-12-04') $$;
CREATE OR REPLACE FUNCTION public.member_visit_feed(_user uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, user_id uuid, subscription_id uuid, service text, visit_date date, time_window text, status text, scheduled_start timestamptz, scheduled_end timestamptz, street text, customer_first_name text, size_tier smallint, visit_kind text, completed_at timestamptz, jobber_visit_id text, source text, after_photos jsonb)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO public AS $$
 WITH u AS (SELECT CASE WHEN _user IS NOT NULL AND (auth.uid() IS NULL OR public.current_user_admin()) THEN _user ELSE auth.uid() END AS uid)
 SELECT v.id,v.user_id,v.subscription_id,v.service::text,v.visit_date,v.time_window,v.status::text,v.scheduled_start,v.scheduled_end,v.street,v.customer_first_name,v.size_tier,v.visit_kind,v.completed_at,v.jobber_visit_id,'tidy',NULL::jsonb
 FROM public.visits v,u WHERE v.user_id=u.uid AND (v.subscription_id IS NULL OR NOT public.subscription_jobber_owned(v.subscription_id))
 UNION ALL
 SELECT j.id,j.user_id,j.subscription_id,j.service_line,(j.start_at AT TIME ZONE 'America/New_York')::date,to_char(j.start_at AT TIME ZONE 'America/New_York','FMHH12:MI AM')||' – '||to_char(j.end_at AT TIME ZONE 'America/New_York','FMHH12:MI AM'),CASE WHEN j.customer_skipped_at IS NOT NULL THEN 'skipped' WHEN j.status='complete' THEN 'complete' WHEN j.deleted_at IS NOT NULL THEN 'canceled' ELSE 'scheduled' END,j.start_at,j.end_at,split_part(j.address,',',1),j.customer_first_name,j.size_tier,j.visit_kind,j.completed_at,j.jobber_visit_id,'jobber',NULL::jsonb
 FROM public.jobber_visits j,u WHERE j.user_id=u.uid AND NOT j.is_test AND (j.deleted_at IS NULL OR j.customer_skipped_at IS NOT NULL);
 $$;