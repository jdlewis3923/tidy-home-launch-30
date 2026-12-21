-- Customer messaging go-live (owner, 21 Dec 2026): one sender per touchpoint, referral emitters on the
-- real (Jobber) visit path, personal /r/ links in tokens, and a go-live cutoff so nothing older can send.

CREATE OR REPLACE FUNCTION public.lifecycle_money(_cents integer)
 RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $fn$
  SELECT '$' || regexp_replace(trim(to_char(coalesce(_cents,0)/100.0,'FM999999990.00')),'\.00$','')
$fn$;

CREATE OR REPLACE FUNCTION public.lifecycle_plan_label(_services text[], _lang text)
 RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $fn$
  SELECT coalesce(string_agg(CASE WHEN _lang='es' THEN
      CASE s WHEN 'cleaning' THEN 'Limpieza del Hogar' WHEN 'lawn' THEN 'Cuidado de la Grama' WHEN 'detailing' THEN 'Cuidado del Carro' ELSE initcap(s) END
    ELSE CASE s WHEN 'cleaning' THEN 'House Cleaning' WHEN 'lawn' THEN 'Lawn Care' WHEN 'detailing' THEN 'Car Care' ELSE initcap(s) END END, ' + ' ORDER BY ord), CASE WHEN _lang='es' THEN 'tu plan' ELSE 'your plan' END)
  FROM unnest(coalesce(_services,'{}'::text[])) WITH ORDINALITY AS u(s, ord)
$fn$;

-- Referral emitters shared by website visits, Jobber visits, ratings and the daily planner.
--   friend's first completed visit            -> REFERRAL_FRIEND (once per referral)
--   third completed visit and latest rating 4+ -> REFERRAL        (once per member)
CREATE OR REPLACE FUNCTION public.lifecycle_referral_checks(_user uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE n integer; last_rating integer; rid uuid;
BEGIN
 IF _user IS NULL THEN RETURN; END IF;
 SELECT count(*) INTO n FROM jobber_visits WHERE user_id=_user AND status='complete' AND NOT coalesce(is_test,false) AND deleted_at IS NULL;
 IF n=0 THEN SELECT count(*) INTO n FROM visits WHERE user_id=_user AND status::text='complete' AND NOT coalesce(is_sample,false) AND NOT coalesce(is_redo,false); END IF;
 IF n>=1 THEN
  SELECT id INTO rid FROM referrals WHERE referred_user_id=_user ORDER BY created_at LIMIT 1;
  IF rid IS NOT NULL THEN PERFORM lifecycle_emit_user(_user,'REFERRAL_FRIEND','referral:'||rid||':friend-visit'); END IF;
 END IF;
 IF n>=3 THEN
  SELECT coalesce(stars,rating) INTO last_rating FROM visit_ratings WHERE user_id=_user AND coalesce(stars,rating) IS NOT NULL ORDER BY created_at DESC LIMIT 1;
  IF last_rating>=4 THEN PERFORM lifecycle_emit_user(_user,'REFERRAL','member:'||_user||':visit3'); END IF;
 END IF;
EXCEPTION WHEN OTHERS THEN
 RAISE WARNING 'lifecycle_referral_checks failed for %: %', _user, SQLERRM;
END $fn$;
REVOKE ALL ON FUNCTION public.lifecycle_referral_checks(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lifecycle_referral_checks(uuid) TO service_role;

-- Jobber is the schedule of record: a completed Jobber visit runs the same referral checks. Never blocks the visit update.
CREATE OR REPLACE FUNCTION public.lifecycle_jobber_visit_complete()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
 IF NEW.status='complete' AND OLD.status IS DISTINCT FROM 'complete' AND NOT coalesce(NEW.is_test,false) AND NEW.user_id IS NOT NULL THEN
  PERFORM public.lifecycle_referral_checks(NEW.user_id);
 END IF;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.lifecycle_jobber_visit_complete() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS lifecycle_jobber_visit_complete ON public.jobber_visits;
CREATE TRIGGER lifecycle_jobber_visit_complete AFTER UPDATE OF status ON public.jobber_visits
 FOR EACH ROW EXECUTE FUNCTION public.lifecycle_jobber_visit_complete();

CREATE OR REPLACE FUNCTION public.lifecycle_capture_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n jsonb:=to_jsonb(NEW); o jsonb; cid uuid; ev text; uid uuid; tk jsonb; ct integer; v public.visits; rr record;
BEGIN
 IF TG_OP='UPDATE' THEN o:=to_jsonb(OLD); ELSE o:='{}'; END IF;
 uid:=nullif(n->>'user_id','')::uuid;
 IF TG_TABLE_NAME='leads' THEN
  cid:=lifecycle_capture_contact(n->>'email',n->>'phone',n->>'first_name',n->>'last_name',n->>'zip','en',(n->>'sms_consent')::boolean);
  PERFORM lifecycle_dispatch_internal(cid,'PRICE_SEEN','lead:'||NEW.id,'{}');
 ELSIF TG_TABLE_NAME='waitlist' THEN
  cid:=lifecycle_capture_contact(n->>'email',NULL,NULL,NULL,n->>'zip','en',false);
  PERFORM lifecycle_dispatch_internal(cid,'OUT_OF_AREA','waitlist:'||NEW.id,'{}');
 ELSIF TG_TABLE_NAME='reservations' THEN
  cid:=lifecycle_capture_contact(NEW.email,NEW.phone,NEW.first_name,NEW.last_name,NEW.zip,NEW.lang,NEW.sms_consent,NEW.is_test_row);
  UPDATE contacts SET user_id=coalesce(NEW.user_id,user_id) WHERE id=cid AND (user_id IS NULL OR user_id=NEW.user_id);
  SELECT jsonb_build_object('convert_date',conversion_date,'launch',first_visit_date) INTO tk FROM launch_config WHERE scope='home';
  IF tk IS NULL THEN SELECT jsonb_build_object('convert_date',conversion_date,'launch',first_visit_date) INTO tk FROM launch_config WHERE first_visit_date IS NOT NULL ORDER BY scope LIMIT 1; END IF;
  IF NOT coalesce((SELECT start_date_public FROM launch_config WHERE scope='global'),false) THEN tk:='{}'::jsonb; END IF;
  tk:=coalesce(tk,'{}')||jsonb_build_object('founding_number',NEW.founding_number,'zip_name',NEW.zip,'plan',public.lifecycle_plan_label(NEW.services,NEW.lang),'price_month',public.lifecycle_money(NEW.monthly_cents));
  -- One sender: only a brand-new, priced reservation enters RESERVED. Status edits never re-dispatch; custom quotes are acknowledged by the confirmation itself.
  IF TG_OP='INSERT' AND NOT coalesce(NEW.custom_quote,false) THEN PERFORM lifecycle_dispatch_internal(cid,'RESERVED','reservation:'||NEW.id||':'||NEW.status,tk); END IF;
 ELSIF TG_TABLE_NAME='invoices' THEN
  IF NEW.status::text='failed' AND o->>'status' IS DISTINCT FROM 'failed' THEN ev:='PAYMENT_FAILED';
  ELSIF NEW.status::text='paid' AND o->>'status'='failed' THEN ev:='RECOVERED'; IF NOT EXISTS(SELECT 1 FROM contacts WHERE user_id=uid AND welcome_at IS NOT NULL) THEN PERFORM lifecycle_emit_user(uid,'PAID','invoice:'||NEW.id||':first-paid'); END IF;
  ELSIF NEW.status::text='paid' AND o->>'status' IS DISTINCT FROM 'paid' THEN ev:='PAID'; END IF;
  IF ev IS NOT NULL THEN PERFORM lifecycle_emit_user(uid,ev,'invoice:'||NEW.id||':'||ev,jsonb_build_object('pay_link',coalesce(NEW.receipt_url,'https://jointidy.co/billing'))); END IF;
 ELSIF TG_TABLE_NAME='subscriptions' AND TG_OP='UPDATE' THEN
  IF coalesce((n->>'is_test')::boolean,false) OR coalesce((n->>'is_sample')::boolean,false) THEN RETURN NEW; END IF;
  IF NEW.status::text='canceled' AND OLD.status::text<>'canceled' THEN ev:='CANCELLED';
  ELSIF NEW.status::text='paused' AND OLD.status::text<>'paused' AND NEW.stripe_status IS DISTINCT FROM 'past_due' AND NEW.stripe_status IS DISTINCT FROM 'incomplete' AND coalesce(NEW.latest_invoice_attempt_count,0)=0 THEN ev:='PAUSED';
  ELSIF NEW.status::text='active' AND OLD.status::text='paused' AND coalesce(OLD.latest_invoice_attempt_count,0)=0 THEN ev:='RESUMED';
  ELSIF NEW.plan_lines IS DISTINCT FROM OLD.plan_lines OR NEW.car_wash_key IS DISTINCT FROM OLD.car_wash_key THEN ev:='PLAN_CHANGED'; END IF;
  IF ev IS NOT NULL THEN PERFORM lifecycle_emit_user(uid,ev,'subscription:'||NEW.id||':'||ev||':'||NEW.updated_at); END IF;
 ELSIF TG_TABLE_NAME='visits' THEN
  IF NEW.is_sample THEN RETURN NEW; END IF;
  tk:=jsonb_build_object('visit_id',NEW.id,'service',coalesce(NEW.service_type::text,NEW.service::text),'visit_date',NEW.visit_date,'time_window',NEW.time_window,'reason',coalesce(NEW.outcome_reason,NEW.lifecycle_reason,'Tidy is reviewing this visit.'),'link','https://jointidy.co/dashboard/visit/'||NEW.id,'rating_link','https://jointidy.co/rate?t='||coalesce(NEW.rate_token,''),'pro_name',coalesce(NEW.crew_name,'Your Tidy Pro'),'eta','soon');
  IF NEW.assigned_pro_id IS NOT NULL AND o->>'assigned_pro_id' IS DISTINCT FROM n->>'assigned_pro_id' THEN PERFORM lifecycle_emit_user(uid,'PRO_ASSIGNED','visit:'||NEW.id||':pro:'||NEW.assigned_pro_id,tk); END IF;
  IF TG_OP='UPDATE' THEN
   IF NEW.status::text='on_the_way' AND OLD.status::text<>'on_the_way' THEN ev:='ON_THE_WAY';
   ELSIF NEW.status::text='in_progress' AND OLD.status::text<>'in_progress' THEN ev:='ARRIVED';
   ELSIF NEW.status::text='complete' AND OLD.status::text<>'complete' THEN ev:='VISIT_COMPLETE';
   ELSIF NEW.status::text='skipped' AND OLD.status::text<>'skipped' THEN ev:='CUSTOMER_SKIPPED';
   ELSIF NEW.status::text='canceled' AND OLD.status::text<>'canceled' THEN ev:=CASE WHEN NEW.lifecycle_reason IN ('customer_skip','skip') THEN 'CUSTOMER_SKIPPED' WHEN NEW.lifecycle_reason='day_changed' THEN NULL WHEN NEW.lifecycle_reason ILIKE '%weather%' THEN 'WEATHER' ELSE 'TIDY_CANCELLED' END;
   ELSIF NEW.visit_outcome IS DISTINCT FROM OLD.visit_outcome AND NEW.visit_outcome IS NOT NULL THEN ev:=CASE WHEN NEW.visit_outcome ILIKE '%access%' THEN 'ACCESS_ISSUE' WHEN NEW.visit_outcome ILIKE '%safety%' THEN 'SAFETY_HOLD' WHEN NEW.visit_outcome ILIKE '%scope%' THEN 'SCOPE_MISMATCH' ELSE 'NO_SHOW' END; END IF;
   IF ev IS NOT NULL THEN PERFORM lifecycle_emit_user(uid,ev,'visit:'||NEW.id||':'||ev,tk); END IF;
   IF ev='VISIT_COMPLETE' AND NOT NEW.is_redo THEN
    -- Referral ask (3rd visit, rating 4+) and the friend's first-visit note share one checker with Jobber visits.
    PERFORM public.lifecycle_referral_checks(uid);
   END IF;
  END IF;
 ELSIF TG_TABLE_NAME='visit_ratings' THEN
  IF NEW.visit_id IS NOT NULL THEN SELECT * INTO v FROM visits WHERE id=NEW.visit_id; END IF;
  IF coalesce(v.is_sample,false) THEN RETURN NEW; END IF;
  uid:=coalesce(v.user_id,NEW.user_id);
  IF uid IS NOT NULL AND coalesce(NEW.stars,NEW.rating) IS NOT NULL THEN
   ev:=CASE WHEN coalesce(NEW.stars,NEW.rating)<=3 THEN 'RATING_LOW' ELSE 'RATING_GOOD' END;
   PERFORM lifecycle_emit_user(uid,ev,'rating:'||NEW.id,jsonb_build_object('visit_id',coalesce(v.id::text,NEW.job_id::text),'rating',coalesce(NEW.stars,NEW.rating)));
   PERFORM public.lifecycle_referral_checks(uid);
  END IF;
 ELSIF TG_TABLE_NAME='visit_moves' THEN
  SELECT * INTO v FROM visits WHERE id=NEW.visit_id;
  ev:=CASE WHEN public.has_role(auth.uid(),'admin') OR auth.role()='service_role' THEN CASE WHEN NEW.reason ILIKE '%weather%' THEN 'WEATHER' ELSE 'TIDY_RESCHEDULED' END ELSE 'CUSTOMER_RESCHEDULED' END;
  PERFORM lifecycle_emit_user(v.user_id,ev,'move:'||NEW.id,jsonb_build_object('visit_date',NEW.to_date,'time_window',v.time_window,'service',v.service_type,'reason',NEW.reason));
 ELSIF TG_TABLE_NAME='addon_requests' THEN
  PERFORM lifecycle_emit_user(NEW.customer_id,'ADDON_REQUESTED','addon:'||NEW.id,jsonb_build_object('addon_name',NEW.addon_name));
 ELSIF TG_TABLE_NAME='referrals' AND n->>'credited_at' IS NOT NULL AND o->>'credited_at' IS NULL THEN
  PERFORM lifecycle_emit_user(NEW.referrer_user_id,'REFERRAL_CREDIT','referral:'||NEW.id||':credit',jsonb_build_object('credit_cents',NEW.credit_cents));
 ELSIF TG_TABLE_NAME='member_notifications' THEN
  -- One sender: member notices are emailed by member-ops-tick; they never also queue a lifecycle message.
  NULL;
 END IF;
 RETURN NEW;
END $function$;
CREATE OR REPLACE FUNCTION public.lifecycle_dispatch_internal(_contact_id uuid, _event text, _key text, _tokens jsonb DEFAULT '{}'::jsonb, _at timestamp with time zone DEFAULT now(), _simulation_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE c public.contacts; r public.lifecycle_event_rules; eid uuid; next_stage text; code text; q jsonb; is_change boolean; tk jsonb;
BEGIN

 SELECT * INTO c FROM public.contacts WHERE id=_contact_id FOR UPDATE;
 IF c.id IS NULL THEN RAISE EXCEPTION 'contact not found'; END IF;
 IF _simulation_id IS NOT NULL AND NOT c.is_test THEN RAISE EXCEPTION 'simulation requires is_test contact'; END IF;
 SELECT * INTO r FROM public.lifecycle_event_rules WHERE event=_event;
 IF r.event IS NULL THEN RAISE EXCEPTION 'unknown lifecycle event: %',_event; END IF;
 SELECT id INTO eid FROM public.lifecycle_events WHERE dedupe_key=_key;
 IF eid IS NOT NULL THEN RETURN jsonb_build_object('duplicate',true,'event_id',eid,'stage',c.lifecycle_stage,'messages','[]'::jsonb); END IF;
 IF _event='PAID' AND c.welcome_at IS NOT NULL AND _simulation_id IS NULL THEN RETURN jsonb_build_object('duplicate',true,'stage',c.lifecycle_stage,'messages','[]'::jsonb); END IF;
 next_stage:=coalesce(r.stage,c.lifecycle_stage);
 -- Lead drafts must not pull a reserved or paying member backwards.
 IF _event IN ('PRICE_SEEN','RES_STARTED','OUT_OF_AREA','FOUNDING_FULL','CUSTOM_QUOTE','CHECKOUT_ABANDONED') AND c.lifecycle_stage IN ('RESERVED','CONVERTING','WELCOME','ACTIVE','PAYMENT_FAILED','PAUSE','CANCELLED') THEN next_stage:=c.lifecycle_stage; END IF;
 -- A reservation edit or a payment-opens note never pulls a paying member backwards.
 IF _event IN ('RESERVED','CONVERTING') AND c.lifecycle_stage IN ('WELCOME','ACTIVE','PAYMENT_FAILED','PAUSE') THEN next_stage:=c.lifecycle_stage; END IF;
 IF c.user_id IS NOT NULL THEN SELECT referral_code INTO code FROM public.profiles WHERE user_id=c.user_id AND referral_code IS NOT NULL LIMIT 1; END IF;
 IF code IS NULL AND c.email IS NOT NULL THEN SELECT referral_code INTO code FROM public.reservations WHERE lower(email)=lower(c.email) AND referral_code IS NOT NULL ORDER BY created_at DESC LIMIT 1; END IF;
 is_change:=next_stage IS DISTINCT FROM c.lifecycle_stage OR NOT EXISTS(SELECT 1 FROM public.message_queue WHERE contact_id=c.id AND queue_scope='stage');
 tk:=jsonb_build_object('first',coalesce(c.first_name,'there'),'link','https://jointidy.co/account','pay_link','https://jointidy.co/billing','rating_link','https://jointidy.co/account','referral_link',CASE WHEN code IS NULL THEN 'https://jointidy.co/refer' ELSE 'https://jointidy.co/r/'||code END,'review_link','https://jointidy.co/#reviews','zip_name',coalesce(c.zip,''))||coalesce(_tokens,'{}')||CASE WHEN code IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('referral_code',code) END;
 INSERT INTO public.lifecycle_events(contact_id,event,dedupe_key,tokens,occurred_at,simulation_id,prior_stage,next_stage)
 VALUES(c.id,r.event,_key,tk,_at,_simulation_id,c.lifecycle_stage,next_stage) RETURNING id INTO eid;
 IF r.stage IS NOT NULL AND is_change THEN
  UPDATE public.message_queue SET status='cancelled',error='stage advanced' WHERE contact_id=c.id AND queue_scope='stage' AND status='queued';
  UPDATE public.contacts SET lifecycle_stage=next_stage,stage_entered_at=_at,updated_at=now(),welcome_at=CASE WHEN _event='PAID' THEN coalesce(welcome_at,_at) ELSE welcome_at END WHERE id=c.id;
  INSERT INTO public.message_queue(contact_id,stage,step_order,template_key,channel,marketing,tokens,send_at,event_id,queue_scope,force_shadow,simulation_id)
  SELECT c.id,s.stage,s.step_order,s.template_key,s.channel,s.marketing,tk,public.lifecycle_next_send_time(_at+make_interval(mins=>s.delay_minutes)),eid,'stage',c.is_test OR _simulation_id IS NOT NULL,_simulation_id
  FROM public.lifecycle_sequences s WHERE s.stage=next_stage AND s.active AND s.stage NOT IN ('EVERY_VISIT','REFERRAL','CARD_EXPIRING','RETENTION_3M','RETENTION_6M','REVIEW','SKIP_PATTERN','OVERFLOW','PAYMENT_RECOVERED','MONTHLY_RECEIPT') ON CONFLICT DO NOTHING;
 END IF;
 INSERT INTO public.message_queue(contact_id,stage,template_key,channel,marketing,tokens,send_at,event_id,queue_scope,force_shadow,simulation_id)
 SELECT c.id,coalesce(r.stage,c.lifecycle_stage),t.key,t.channel,r.marketing,tk,public.lifecycle_next_send_time(_at+CASE WHEN t.key LIKE 'visit_rating_%' THEN interval '1 hour' ELSE interval '0' END),eid,CASE WHEN _event IN ('WINBACK_30','WINBACK_90','COLD_45','COLD_90') THEN 'stage' ELSE 'event' END,c.is_test OR _simulation_id IS NOT NULL,_simulation_id
 FROM public.lifecycle_templates t WHERE t.key=ANY(r.templates) AND t.active ON CONFLICT DO NOTHING;
 IF r.urgent AND NOT c.is_test AND _simulation_id IS NULL THEN
  INSERT INTO public.admin_alerts(alert_type,level,category,tier,title,body,dedupe_key,context)
  VALUES('lifecycle_event','critical','operations','urgent',coalesce(c.first_name,'Member')||' needs help',_event||': '||coalesce(tk->>'reason','Review the member reply.'),'lifecycle:'||_key,jsonb_build_object('contact_id',c.id,'event_id',eid));
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'channel',m.channel,'send_at',m.send_at,'template_key',m.template_key,'status',m.status,'marketing',m.marketing,'body',CASE WHEN c.lang='es' AND t.es_reviewed THEN t.body_es ELSE t.body_en END,'subject',CASE WHEN c.lang='es' AND t.es_reviewed THEN t.subject_es ELSE t.subject_en END,'tokens',m.tokens) ORDER BY m.send_at,m.channel),'[]') INTO q FROM public.message_queue m LEFT JOIN public.lifecycle_templates t ON t.key=m.template_key AND t.channel=m.channel WHERE m.event_id=eid;
 RETURN jsonb_build_object('event_id',eid,'event',_event,'prior_stage',c.lifecycle_stage,'stage',next_stage,'duplicate',false,'messages',q);
END $function$;
CREATE OR REPLACE FUNCTION public.lifecycle_daily_events(_at timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE d date:=(_at AT TIME ZONE 'America/New_York')::date; c record; v record; s record; n integer:=0; cfg record; expiry date; go timestamptz;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
 -- Go-live cutoff: nothing that happened before it may start a sequence. Payment-opens notes start when the owner sends the confirm email (reservation-admin).
 SELECT (value#>>'{}')::timestamptz INTO go FROM app_settings WHERE key='lifecycle_go_live_at';
 go:=coalesce(go,'infinity'::timestamptz);
 FOR v IN SELECT * FROM visits WHERE visit_date=d+1 AND status::text='scheduled' AND NOT is_sample AND (subscription_id IS NULL OR NOT public.subscription_jobber_owned(subscription_id)) LOOP
  PERFORM lifecycle_emit_user(v.user_id,'VISIT_REMINDER','visit:'||v.id||':reminder',jsonb_build_object('visit_id',v.id,'service',v.service_type,'time_window',v.time_window,'pro_name',coalesce(v.crew_name,'Your Tidy Pro')),(d+time '17:00') AT TIME ZONE 'America/New_York');
 END LOOP;
 -- Jobber-owned plans: reminders come from the Jobber mirror only.
 FOR v IN SELECT * FROM jobber_visits WHERE (start_at AT TIME ZONE 'America/New_York')::date=d+1 AND deleted_at IS NULL AND customer_skipped_at IS NULL AND status IS DISTINCT FROM 'complete' AND NOT is_test AND user_id IS NOT NULL LOOP
  PERFORM lifecycle_emit_user(v.user_id,'VISIT_REMINDER','jvisit:'||v.id||':reminder',jsonb_build_object('visit_id',v.id,'service',v.service_line,'time_window',to_char(v.start_at AT TIME ZONE 'America/New_York','FMHH12:MI AM')||' – '||to_char(v.end_at AT TIME ZONE 'America/New_York','FMHH12:MI AM'),'pro_name','Your Tidy Pro'),(d+time '17:00') AT TIME ZONE 'America/New_York');
 END LOOP;
 FOR s IN SELECT * FROM subscriptions WHERE status::text='active' LOOP
  IF extract(day FROM d)=1 AND coalesce(s.free_addons_per_month,0)>0 THEN PERFORM lifecycle_emit_user(s.user_id,'BUNDLE_GIFT','gift:'||s.user_id||':'||to_char(d,'YYYY-MM'),'{}',_at); END IF;
  IF extract(isodow FROM d)=1 AND extract(day FROM d)<=7 THEN PERFORM lifecycle_emit_user(s.user_id,'MONTHLY_EMAIL','monthly:'||s.user_id||':'||to_char(d,'YYYY-MM'),jsonb_build_object('plan',public.lifecycle_plan_label(s.services::text[],public.user_lang(s.user_id)),'price_month',public.lifecycle_money(s.monthly_total_cents)),_at); END IF;
  IF d>=s.created_at::date+interval '3 months' AND d<s.created_at::date+interval '3 months 1 day' THEN PERFORM lifecycle_emit_user(s.user_id,'ANNIVERSARY_3M','anniversary:'||s.user_id||':3', '{}' ,_at); END IF;
  IF d>=s.created_at::date+interval '6 months' AND d<s.created_at::date+interval '6 months 1 day' THEN PERFORM lifecycle_emit_user(s.user_id,'ANNIVERSARY_6M','anniversary:'||s.user_id||':6','{}',_at); END IF;
  IF s.card_exp_month BETWEEN 1 AND 12 AND s.card_exp_year IS NOT NULL THEN
   expiry:=(make_date(s.card_exp_year,s.card_exp_month,1)+interval '1 month - 1 day')::date;
   IF expiry-d IN (30,7) THEN PERFORM lifecycle_emit_user(s.user_id,'CARD_EXPIRING_'||(expiry-d),'card:'||s.id||':'||expiry||':'||(expiry-d),jsonb_build_object('deadline',expiry),_at); END IF;
  END IF;
  IF (SELECT count(*) FROM visits WHERE user_id=s.user_id AND status::text='skipped' AND visit_date>=d-60)+(SELECT count(*) FROM jobber_visits WHERE user_id=s.user_id AND customer_skipped_at IS NOT NULL AND start_at>=(d-60))>=2 THEN
   PERFORM lifecycle_emit_user(s.user_id,'SKIP_PATTERN','skip-pattern:'||s.user_id||':'||to_char(d,'YYYY-MM'),'{}',_at);
  END IF;
 END LOOP;

 FOR c IN SELECT * FROM contacts WHERE NOT is_test AND lifecycle_stage IN ('PRICE_SEEN','RES_STARTED','CHECKOUT_ABANDONED','POPUP','CUSTOM_QUOTE') AND stage_entered_at<=_at-interval '30 days' AND stage_entered_at>=go LOOP
  PERFORM lifecycle_dispatch_internal(c.id,'COLD','cold:'||c.id||':'||c.stage_entered_at,'{}',_at);
 END LOOP;
 FOR c IN SELECT * FROM contacts WHERE NOT is_test AND lifecycle_stage='CANCELLED' AND stage_entered_at<=_at-interval '91 days' AND stage_entered_at>=go LOOP
  PERFORM lifecycle_dispatch_internal(c.id,'COLD','cold-cancel:'||c.id||':'||c.stage_entered_at,'{}',_at);
 END LOOP;
 -- Referral ask and friend's first-visit note for anyone the visit or rating trigger did not catch.
 FOR s IN SELECT DISTINCT user_id FROM subscriptions WHERE status::text='active' AND NOT coalesce(is_test,false) AND user_id IS NOT NULL LOOP
  PERFORM public.lifecycle_referral_checks(s.user_id);
 END LOOP;
 RETURN jsonb_build_object('ok',true,'date',d,'converting',n);
END $function$;
