CREATE OR REPLACE FUNCTION public.map_prepare_message(_id uuid,_parsed jsonb,_actions jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE m public.map_messages; em text:=lower(nullif(_parsed->>'email','')); ph text:=nullif(_parsed->>'phone',''); cid uuid; uid uuid; rid uuid; lid uuid; matches integer; a jsonb;
BEGIN
 IF NOT public.is_service_caller() THEN RAISE EXCEPTION 'service only'; END IF;
 SELECT * INTO m FROM map_messages WHERE id=_id FOR UPDATE; IF NOT FOUND THEN RETURN false; END IF;
 IF jsonb_typeof(_parsed)<>'object' OR jsonb_typeof(_actions)<>'array' OR NOT (_parsed->>'category'=ANY(ARRAY['SIGNUP','CONVERT','RESCHEDULE','BILLING','CANCEL','COMPLAINT','PRO','SPAM','URGENT','UNKNOWN'])) THEN RAISE EXCEPTION 'invalid extracted message'; END IF;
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
 IF _parsed->>'category'='SIGNUP' AND NOT m.is_test AND (em IS NOT NULL OR ph IS NOT NULL) THEN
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
END $fn$;
REVOKE ALL ON FUNCTION public.map_prepare_message(uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.map_prepare_message(uuid,jsonb,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.map_claim_action(_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE a public.map_actions;
BEGIN
 IF NOT public.is_service_caller() THEN RAISE EXCEPTION 'service only'; END IF;
 SELECT * INTO a FROM map_actions WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR a.state NOT IN ('pending','failed') OR a.due_at>now() OR a.attempts>=5 THEN RETURN NULL; END IF;
 IF a.channel='sms' AND EXISTS(SELECT 1 FROM map_messages WHERE id=a.message_id AND category='PRO') THEN UPDATE map_actions SET state='canceled',error_message='Candidate SMS forbidden' WHERE id=_id; RETURN NULL; END IF;
 UPDATE map_actions SET state='claimed',claim_token=gen_random_uuid(),claimed_at=now(),attempts=attempts+1 WHERE id=_id RETURNING * INTO a; RETURN to_jsonb(a);
END $fn$;