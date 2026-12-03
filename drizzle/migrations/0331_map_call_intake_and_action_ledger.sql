CREATE TABLE public.map_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), message_key text NOT NULL UNIQUE, content_hash text NOT NULL, channel text NOT NULL CHECK(channel IN ('email','sms','test')), received_at timestamptz NOT NULL, raw jsonb NOT NULL, parsed jsonb NOT NULL DEFAULT '{}', category text NOT NULL DEFAULT 'UNKNOWN', confidence numeric NOT NULL DEFAULT 0 CHECK(confidence BETWEEN 0 AND 1), contact_id uuid REFERENCES public.contacts(id), member_id uuid, reservation_id uuid REFERENCES public.reservations(id), lead_id uuid REFERENCES public.leads(id), lead_token text UNIQUE DEFAULT encode(extensions.gen_random_bytes(24),'hex'), token_expires_at timestamptz NOT NULL DEFAULT now()+interval '30 days', actions_taken jsonb NOT NULL DEFAULT '[]', status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','auto_handled','needs_justin','failed')), error_message text, is_test boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), handled_at timestamptz
);
GRANT SELECT ON public.map_messages TO authenticated;
GRANT ALL ON public.map_messages TO service_role;
ALTER TABLE public.map_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY map_messages_admin ON public.map_messages FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE UNIQUE INDEX map_message_hash_once ON public.map_messages(content_hash,channel,is_test);
CREATE INDEX map_messages_status_time ON public.map_messages(status,created_at);
CREATE TABLE public.map_actions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), message_id uuid NOT NULL REFERENCES public.map_messages(id), action_key text NOT NULL, channel text NOT NULL CHECK(channel IN ('sms','email','owner','issue')), kind text NOT NULL, marketing boolean NOT NULL DEFAULT false, due_at timestamptz NOT NULL DEFAULT now(), state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','claimed','accepted','queued','failed','uncertain','canceled','simulated')), claim_token uuid, claimed_at timestamptz, attempts integer NOT NULL DEFAULT 0, provider_id text, error_message text, result jsonb, finished_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(message_id,action_key)
);
GRANT SELECT ON public.map_actions TO authenticated;
GRANT ALL ON public.map_actions TO service_role;
ALTER TABLE public.map_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY map_actions_admin ON public.map_actions FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE INDEX map_actions_pending_due ON public.map_actions(state,due_at);
CREATE TABLE public.map_issues (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), message_id uuid NOT NULL UNIQUE REFERENCES public.map_messages(id), member_id uuid, reservation_id uuid, kind text NOT NULL, description text NOT NULL, status text NOT NULL DEFAULT 'open', is_test boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.map_issues TO authenticated;
GRANT ALL ON public.map_issues TO service_role;
ALTER TABLE public.map_issues ENABLE ROW LEVEL SECURITY;
CREATE POLICY map_issues_admin ON public.map_issues FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE TABLE public.map_source_inventory (
 source text NOT NULL, source_day date NOT NULL, message_ids jsonb NOT NULL, expected_count integer NOT NULL CHECK(expected_count>=0), is_test boolean NOT NULL DEFAULT false, checked_at timestamptz, missing_ids jsonb, recorded_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(source,source_day,is_test)
);
GRANT SELECT ON public.map_source_inventory TO authenticated;
GRANT ALL ON public.map_source_inventory TO service_role;
ALTER TABLE public.map_source_inventory ENABLE ROW LEVEL SECURITY;
CREATE POLICY map_inventory_admin ON public.map_source_inventory FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
INSERT INTO public.app_settings(key,value) VALUES('map_auto_reply_enabled','false'::jsonb) ON CONFLICT(key) DO NOTHING;
CREATE OR REPLACE FUNCTION public.map_ingest(_key text,_hash text,_channel text,_received timestamptz,_raw jsonb,_parsed jsonb,_actions jsonb,_test boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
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
 SELECT count(DISTINCT p.user_id) INTO matches FROM profiles p WHERE ((em IS NOT NULL AND lower(p.email)=em) OR (ph IS NOT NULL AND regexp_replace(p.phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g'))) AND EXISTS(SELECT 1 FROM subscriptions s WHERE s.user_id=p.user_id AND s.is_test=_test);
 IF matches=1 THEN SELECT p.user_id INTO uid FROM profiles p WHERE ((em IS NOT NULL AND lower(p.email)=em) OR (ph IS NOT NULL AND regexp_replace(p.phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g'))) AND EXISTS(SELECT 1 FROM subscriptions s WHERE s.user_id=p.user_id AND s.is_test=_test) LIMIT 1; END IF;
 END IF;
 SELECT count(DISTINCT id) INTO matches FROM reservations WHERE is_test_row=_test AND status IN ('reserved','invited') AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND regexp_replace(phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g')));
 IF matches=1 THEN SELECT id INTO rid FROM reservations WHERE is_test_row=_test AND status IN ('reserved','invited') AND ((em IS NOT NULL AND lower(email)=em) OR (ph IS NOT NULL AND regexp_replace(phone,'[^0-9]','','g')=regexp_replace(ph,'[^0-9]','','g'))) LIMIT 1; END IF;
 END IF;
 IF _parsed->>'category'='SIGNUP' AND NOT _test AND (em IS NOT NULL OR ph IS NOT NULL) THEN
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
END $fn$;
REVOKE ALL ON FUNCTION public.map_ingest(text,text,text,timestamptz,jsonb,jsonb,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.map_ingest(text,text,text,timestamptz,jsonb,jsonb,jsonb,boolean) TO service_role;
CREATE OR REPLACE FUNCTION public.map_claim_action(_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE a public.map_actions;
BEGIN
 IF NOT public.is_service_caller() THEN RAISE EXCEPTION 'service only'; END IF;
 SELECT * INTO a FROM map_actions WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR a.state NOT IN ('pending','failed') OR a.due_at>now() OR a.attempts>=5 THEN RETURN NULL; END IF;
 UPDATE map_actions SET state='claimed',claim_token=gen_random_uuid(),claimed_at=now(),attempts=attempts+1 WHERE id=_id RETURNING * INTO a;
 RETURN to_jsonb(a);
END $fn$;
REVOKE ALL ON FUNCTION public.map_claim_action(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.map_claim_action(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.map_finish_action(_id uuid,_token uuid,_state text,_provider text,_error text,_result jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE mid uuid;
BEGIN
 IF NOT public.is_service_caller() THEN RAISE EXCEPTION 'service only'; END IF;
 IF _state NOT IN ('accepted','queued','failed','uncertain','canceled','simulated') THEN RAISE EXCEPTION 'invalid finish'; END IF;
 UPDATE map_actions SET state=_state,provider_id=_provider,error_message=left(_error,500),result=_result,finished_at=now(),due_at=CASE WHEN _state='failed' THEN now()+interval '15 minutes' ELSE due_at END WHERE id=_id AND claim_token=_token AND state='claimed' RETURNING message_id INTO mid;
 IF mid IS NULL THEN RETURN false; END IF;
 UPDATE map_messages m SET actions_taken=(SELECT coalesce(jsonb_agg(jsonb_build_object('key',action_key,'state',state,'provider_id',provider_id,'at',finished_at) ORDER BY created_at),'[]') FROM map_actions WHERE message_id=mid),status=CASE WHEN EXISTS(SELECT 1 FROM map_actions WHERE message_id=mid AND state IN ('failed','uncertain')) THEN 'failed' WHEN EXISTS(SELECT 1 FROM map_actions WHERE message_id=mid AND channel='owner' AND kind='urgent' AND state IN ('accepted','simulated')) THEN 'needs_justin' WHEN EXISTS(SELECT 1 FROM map_actions WHERE message_id=mid AND state IN ('pending','claimed') AND NOT marketing) THEN 'new' ELSE 'auto_handled' END,updated_at=now() WHERE m.id=mid;
 RETURN true;
END $fn$;
REVOKE ALL ON FUNCTION public.map_finish_action(uuid,uuid,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.map_finish_action(uuid,uuid,text,text,text,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.map_reservation_stop_reminders() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
BEGIN
 UPDATE map_actions a SET state='canceled',finished_at=now(),error_message='Caller reserved' FROM map_messages m WHERE a.message_id=m.id AND a.marketing AND a.state IN ('pending','failed','queued') AND m.is_test=coalesce(NEW.is_test_row,false) AND ((nullif(NEW.email,'') IS NOT NULL AND lower(m.parsed->>'email')=lower(NEW.email)) OR (nullif(NEW.phone,'') IS NOT NULL AND regexp_replace(m.parsed->>'phone','[^0-9]','','g')=regexp_replace(NEW.phone,'[^0-9]','','g')));
 UPDATE sms_outbox o SET status='canceled' WHERE o.status='queued' AND EXISTS(SELECT 1 FROM map_actions a JOIN map_messages m ON m.id=a.message_id WHERE a.state='canceled' AND a.marketing AND o.idempotency_key='map:'||m.id||':'||a.action_key);
 RETURN NEW;
END $fn$;
CREATE TRIGGER map_stop_reminders_after_reservation AFTER INSERT OR UPDATE OF email,phone,status ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.map_reservation_stop_reminders();