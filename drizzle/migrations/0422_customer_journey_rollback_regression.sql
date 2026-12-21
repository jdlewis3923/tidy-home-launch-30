CREATE OR REPLACE FUNCTION public.customer_journey_regression() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE c uuid; eid uuid; sid uuid:=gen_random_uuid(); ev record; a jsonb; b jsonb; n int; pass jsonb:='{}'; ident text:=gen_random_uuid()::text; phone text:='+12025550199';
BEGIN
IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
BEGIN
INSERT INTO contacts(first_name,email,lang,is_test,sms_service,sms_marketing,email_marketing) VALUES('Journey sample','journey-'||ident||'@example.invalid','es',true,true,true,true) RETURNING id INTO c;
FOR ev IN SELECT * FROM lifecycle_event_rules ORDER BY event LOOP
 a:=lifecycle_dispatch_internal(c,ev.event,'regression:'||ident||':'||ev.event,jsonb_build_object('referral_code','TIDY-SAMPLE','amount','$10'),now(),sid);
 b:=lifecycle_dispatch_internal(c,ev.event,'regression:'||ident||':'||ev.event,'{}',now(),sid);
 IF NOT coalesce((b->>'duplicate')::boolean,false) THEN RAISE EXCEPTION 'duplicate event guard failed'; END IF;
END LOOP;
SELECT count(*) INTO n FROM message_queue WHERE simulation_id=sid AND NOT force_shadow;
IF n<>0 THEN RAISE EXCEPTION 'simulation not shadow'; END IF;
pass:=jsonb_build_object('events',49,'duplicate_events',true,'simulation_send_blocked',true,'simulation_messages',(SELECT count(*) FROM message_queue WHERE simulation_id=sid));
-- Even an eligible event cannot queue a historical event.
a:=lifecycle_dispatch_internal(c,'OUT_OF_AREA','regression-old:'||ident,'{}','2026-01-01'::timestamptz,NULL);
SELECT count(*) INTO n FROM message_queue WHERE event_id=(a->>'event_id')::uuid;
IF n<>0 THEN RAISE EXCEPTION 'backlog queued'; END IF;
IF EXISTS(SELECT 1 FROM lifecycle_event_rules r WHERE r.live AND cardinality(lifecycle_zap_blockers(r.event))>0) THEN RAISE EXCEPTION 'ON Zap has live event'; END IF;
-- Use only a freshly allocated phone, never merge a real contact.
IF EXISTS(SELECT 1 FROM contacts WHERE contacts.phone=phone) THEN phone:='+1202555'||lpad((floor(random()*10000))::int::text,4,'0'); END IF;
IF EXISTS(SELECT 1 FROM contacts WHERE contacts.phone=phone) THEN RAISE EXCEPTION 'sample phone unavailable'; END IF;
a:=meta_lead_save('regression-'||ident,'Sample','Lead',phone,NULL,'es',jsonb_build_object('services_answer','Car care','form_name','QA'));
b:=meta_lead_save('regression-'||ident,'Sample','Lead',phone,NULL,'es','{}');
IF NOT (b->>'duplicate')::boolean THEN RAISE EXCEPTION 'Meta duplicate failed'; END IF;
SELECT count(*) INTO n FROM leads WHERE external_lead_id='regression-'||ident;
IF n<>1 THEN RAISE EXCEPTION 'Meta lead count failed'; END IF;
SELECT id INTO eid FROM contacts WHERE contacts.phone=phone;
IF EXISTS(SELECT 1 FROM message_queue WHERE contact_id=eid) THEN RAISE EXCEPTION 'Meta lead queued a message'; END IF;
pass:=pass||jsonb_build_object('no_backlog',true,'zap_holds',true,'meta_duplicate',true,'meta_no_messages',true,'rolled_back',true);
RAISE EXCEPTION USING ERRCODE='PZ001',MESSAGE='rollback QA';
EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
END;
RETURN pass;
END $$;
REVOKE ALL ON FUNCTION public.customer_journey_regression() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.customer_journey_regression() TO authenticated;