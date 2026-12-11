-- MAP phone leads: RESERVE calls, out-of-area waitlist, and one phone sign-up per call.
CREATE TABLE IF NOT EXISTS public.map_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL UNIQUE REFERENCES public.map_messages(id) ON DELETE CASCADE,
  caller text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  zip text NOT NULL CHECK (zip ~ '^[0-9]{5}$'),
  service text NOT NULL DEFAULT '',
  lang text NOT NULL DEFAULT 'en' CHECK (lang IN ('en','es')),
  is_test boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS map_waitlist_zip_idx ON public.map_waitlist (zip) WHERE NOT is_test;
ALTER TABLE public.map_waitlist ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.map_waitlist TO authenticated;
GRANT ALL ON public.map_waitlist TO service_role;
CREATE POLICY "Admins read the phone waitlist" ON public.map_waitlist FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));

ALTER TABLE public.assisted_reservations ADD COLUMN IF NOT EXISTS map_message_id uuid REFERENCES public.map_messages(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS assisted_reservations_map_message_key ON public.assisted_reservations (map_message_id) WHERE map_message_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.map_prepare_message(_id uuid, _parsed jsonb, _actions jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE m public.map_messages; em text:=lower(nullif(_parsed->>'email','')); ph text:=nullif(_parsed->>'phone',''); cid uuid; uid uuid; rid uuid; lid uuid; matches integer; a jsonb;
BEGIN
 IF NOT public.is_service_caller() THEN RAISE EXCEPTION 'service only'; END IF;
 SELECT * INTO m FROM map_messages WHERE id=_id FOR UPDATE; IF NOT FOUND THEN RETURN false; END IF;
 IF jsonb_typeof(_parsed)<>'object' OR jsonb_typeof(_actions)<>'array' OR NOT (_parsed->>'category'=ANY(ARRAY['SIGNUP','RESERVE','CONVERT','RESCHEDULE','BILLING','CANCEL','COMPLAINT','PRO','SPAM','URGENT','UNKNOWN'])) THEN RAISE EXCEPTION 'invalid extracted message'; END IF;
 IF EXISTS(SELECT 1 FROM map_actions WHERE message_id=_id AND state NOT IN ('pending','failed','canceled')) THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('map-contact:'||coalesce(em,ph,_id::text)));
 SELECT count(*) INTO matches FROM contacts WHERE is_test=m.is_test AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND phone=ph));
 IF matches=1 THEN SELECT id,user_id INTO cid,uid FROM contacts WHERE is_test=m.is_test AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND phone=ph)) LIMIT 1; END IF;
 IF uid IS NULL THEN
 SELECT count(DISTINCT p.user_id) INTO matches FROM profiles p WHERE ((em IS NOT NULL AND p.user_id IN(SELECT id FROM auth.users WHERE lower(email)=em)) OR (ph IS NOT NULL AND regexp_replace(p.phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g'))) AND EXISTS(SELECT 1 FROM subscriptions s WHERE s.user_id=p.user_id AND s.is_test=m.is_test);
 IF matches=1 THEN SELECT p.user_id INTO uid FROM profiles p WHERE ((em IS NOT NULL AND p.user_id IN(SELECT id FROM auth.users WHERE lower(email)=em)) OR (ph IS NOT NULL AND regexp_replace(p.phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g'))) AND EXISTS(SELECT 1 FROM subscriptions s WHERE s.user_id=p.user_id AND s.is_test=m.is_test) LIMIT 1; END IF;
 END IF;
 SELECT count(*) INTO matches FROM reservations WHERE is_test_row=m.is_test AND status IN ('reserved','invited') AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND regexp_replace(phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g')));
 IF matches=1 THEN SELECT id INTO rid FROM reservations WHERE is_test_row=m.is_test AND status IN ('reserved','invited') AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND regexp_replace(phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g'))) LIMIT 1; END IF;
 IF _parsed->>'category' IN ('SIGNUP','RESERVE') AND NOT m.is_test AND (em IS NOT NULL OR ph IS NOT NULL) THEN
 IF cid IS NULL THEN INSERT INTO contacts(email,phone,first_name,zip,lang,source,src_tag,sms_service,sms_marketing,email_marketing,is_test) VALUES(em,ph,nullif(_parsed->>'caller',''),nullif(_parsed->>'zip',''),coalesce(_parsed->>'language','en'),'map','map',false,false,false,false) RETURNING id INTO cid; END IF;
 SELECT id INTO lid FROM leads WHERE source='map' AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND phone=ph)) ORDER BY created_at LIMIT 1;
 IF lid IS NULL THEN INSERT INTO leads(first_name,email,phone,zip,source,sms_consent) VALUES(nullif(_parsed->>'caller',''),em,ph,nullif(_parsed->>'zip',''),'map',false) RETURNING id INTO lid; END IF;
 END IF;
 UPDATE map_messages SET parsed=_parsed,category=_parsed->>'category',confidence=(_parsed->>'confidence')::numeric,contact_id=cid,member_id=uid,reservation_id=rid,lead_id=lid,status=CASE WHEN jsonb_array_length(_actions)=0 THEN 'auto_handled' ELSE 'new' END,updated_at=now() WHERE id=_id;
 FOR a IN SELECT * FROM jsonb_array_elements(_actions) LOOP
 IF _parsed->>'category'='PRO' AND a->>'channel'='sms' THEN RAISE EXCEPTION 'candidate SMS forbidden'; END IF;
 INSERT INTO map_actions(message_id,action_key,channel,kind,marketing,due_at) VALUES(_id,a->>'key',a->>'channel',a->>'kind',coalesce((a->>'marketing')::boolean,false),m.received_at+coalesce((a->>'delay_hours')::integer,0)*interval '1 hour') ON CONFLICT(message_id,action_key) DO NOTHING;
 END LOOP;
 RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION public.map_ingest(_key text, _hash text, _channel text, _received timestamp with time zone, _raw jsonb, _parsed jsonb, _actions jsonb, _test boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE m public.map_messages; cid uuid; uid uuid; rid uuid; lid uuid; a jsonb; em text:=lower(nullif(_parsed->>'email','')); ph text:=nullif(_parsed->>'phone',''); matches integer;
BEGIN
 IF NOT public.is_service_caller() THEN RAISE EXCEPTION 'service only'; END IF;
 IF length(_key)>300 OR length(_hash)<>64 OR jsonb_typeof(_raw)<>'object' OR jsonb_typeof(_parsed)<>'object' OR jsonb_typeof(_actions)<>'array' OR _received IS NULL THEN RAISE EXCEPTION 'invalid intake'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('map:'||_hash));
 SELECT * INTO m FROM map_messages WHERE message_key=_key OR (content_hash=_hash AND channel=_channel AND is_test=_test) LIMIT 1;
 IF FOUND THEN RETURN jsonb_build_object('id',m.id,'duplicate',true); END IF;
 IF em IS NOT NULL OR ph IS NOT NULL THEN
 SELECT count(DISTINCT id) INTO matches FROM contacts WHERE is_test=_test AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND phone=ph));
 IF matches=1 THEN SELECT id,user_id INTO cid,uid FROM contacts WHERE is_test=_test AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND phone=ph)) LIMIT 1; END IF;
 IF uid IS NULL THEN
 SELECT count(DISTINCT p.user_id) INTO matches FROM profiles p WHERE ((em IS NOT NULL AND p.user_id IN (SELECT id FROM auth.users WHERE lower(email)=em)) OR (ph IS NOT NULL AND regexp_replace(p.phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g'))) AND EXISTS(SELECT 1 FROM subscriptions s WHERE s.user_id=p.user_id AND s.is_test=_test);
 IF matches=1 THEN SELECT p.user_id INTO uid FROM profiles p WHERE ((em IS NOT NULL AND p.user_id IN (SELECT id FROM auth.users WHERE lower(email)=em)) OR (ph IS NOT NULL AND regexp_replace(p.phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g'))) AND EXISTS(SELECT 1 FROM subscriptions s WHERE s.user_id=p.user_id AND s.is_test=_test) LIMIT 1; END IF;
 END IF;
 SELECT count(DISTINCT id) INTO matches FROM reservations WHERE is_test_row=_test AND status IN ('reserved','invited') AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND regexp_replace(phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g')));
 IF matches=1 THEN SELECT id INTO rid FROM reservations WHERE is_test_row=_test AND status IN ('reserved','invited') AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND regexp_replace(phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g'))) LIMIT 1; END IF;
 END IF;
 IF _parsed->>'category' IN ('SIGNUP','RESERVE') AND NOT _test AND (em IS NOT NULL OR ph IS NOT NULL) THEN
 PERFORM pg_advisory_xact_lock(hashtext('map-contact:'||coalesce(em,ph)));
 IF cid IS NULL THEN INSERT INTO contacts(email,phone,first_name,zip,lang,source,src_tag,sms_service,sms_marketing,email_marketing,is_test) VALUES(em,ph,nullif(_parsed->>'caller',''),nullif(_parsed->>'zip',''),coalesce(_parsed->>'language','en'),'map','map',false,false,false,false) RETURNING id INTO cid; END IF;
 SELECT id INTO lid FROM leads WHERE source='map' AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND phone=ph)) ORDER BY created_at LIMIT 1;
 IF lid IS NULL THEN INSERT INTO leads(first_name,email,phone,zip,source,sms_consent) VALUES(nullif(_parsed->>'caller',''),em,ph,nullif(_parsed->>'zip',''),'map',false) RETURNING id INTO lid; END IF;
 END IF;
 INSERT INTO map_messages(message_key,content_hash,channel,received_at,raw,parsed,category,confidence,contact_id,member_id,reservation_id,lead_id,is_test) VALUES(_key,_hash,_channel,_received,_raw,_parsed,_parsed->>'category',(_parsed->>'confidence')::numeric,cid,uid,rid,lid,_test) RETURNING * INTO m;
 FOR a IN SELECT * FROM jsonb_array_elements(_actions) LOOP
 IF _parsed->>'category'='PRO' AND a->>'channel'='sms' THEN RAISE EXCEPTION 'candidate SMS forbidden'; END IF;
 INSERT INTO map_actions(message_id,action_key,channel,kind,marketing,due_at) VALUES(m.id,a->>'key',a->>'channel',a->>'kind',coalesce((a->>'marketing')::boolean,false),_received+coalesce((a->>'delay_hours')::integer,0)*interval '1 hour');
 END LOOP;
 IF jsonb_array_length(_actions)=0 THEN UPDATE map_messages SET status='auto_handled',handled_at=now() WHERE id=m.id; END IF;
 RETURN jsonb_build_object('id',m.id,'duplicate',false);
END $function$;
