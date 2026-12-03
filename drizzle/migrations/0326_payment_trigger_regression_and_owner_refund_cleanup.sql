CREATE OR REPLACE FUNCTION public.payment_trigger_regression()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE uid uuid; sid uuid:=gen_random_uuid(); stripeid text:='sub_trigger_ci_'||sid; iid text:='in_trigger_ci_'||sid; assignments text; events jsonb; ev jsonb; names jsonb;
BEGIN
 SELECT id INTO uid FROM auth.users ORDER BY created_at LIMIT 1;
 IF uid IS NULL THEN RAISE EXCEPTION 'Database regression needs an existing auth fixture user'; END IF;
 SELECT jsonb_agg(tgname ORDER BY tgname) INTO names FROM pg_trigger WHERE tgrelid='public.subscriptions'::regclass AND NOT tgisinternal AND tgenabled<>'D';
 SELECT string_agg(format('%I=%I',attname,attname),',') INTO assignments FROM pg_attribute WHERE attrelid='public.subscriptions'::regclass AND attnum>0 AND NOT attisdropped AND attgenerated='' AND attname NOT IN ('id','user_id','created_at');
 -- Deliberately non-test row inside a rollback-only subtransaction: lifecycle must actually evaluate its real branch.
 BEGIN
  INSERT INTO subscriptions(id,user_id,services,frequency,monthly_total_cents,status,stripe_status,stripe_subscription_id,is_test,is_sample)
  VALUES(sid,uid,ARRAY['lawn']::service_type[],'monthly',4500,'active','active',stripeid,false,false);
  EXECUTE format('UPDATE public.subscriptions SET %s WHERE id=$1',assignments) USING sid;
  UPDATE subscriptions SET status='paused',stripe_status='paused' WHERE id=sid;
  UPDATE subscriptions SET status='active',stripe_status='active' WHERE id=sid;
  UPDATE subscriptions SET status='canceled',stripe_status='canceled' WHERE id=sid;
  IF (SELECT monthly_total_cents FROM subscriptions WHERE id=sid)<>4500 THEN RAISE EXCEPTION 'Monthly amount changed'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback successful subscription regression';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM subscriptions WHERE id=sid) THEN RAISE EXCEPTION 'Regression fixture leaked'; END IF;
 events:=jsonb_build_array(
  jsonb_build_object('type','invoice.paid','livemode',true,'data',jsonb_build_object('object',jsonb_build_object('id',iid,'subscription',stripeid,'amount_paid',4500,'status','paid'))),
  jsonb_build_object('type','customer.subscription.created','livemode',true,'data',jsonb_build_object('object',jsonb_build_object('id',stripeid,'status','active'))),
  jsonb_build_object('type','customer.subscription.updated','livemode',true,'data',jsonb_build_object('object',jsonb_build_object('id',stripeid,'status','active'))));
 BEGIN
  FOR ev IN SELECT value FROM jsonb_array_elements(events||events) LOOP
   -- Mirrors the webhook's invoice-first seed/upsert contract, with all DB triggers enabled.
   INSERT INTO subscriptions(id,user_id,services,frequency,monthly_total_cents,status,stripe_status,stripe_subscription_id,is_test,is_sample)
   VALUES(sid,uid,ARRAY['lawn']::service_type[],'monthly',4500,'active','active',stripeid,false,false)
   ON CONFLICT(stripe_subscription_id) DO UPDATE SET status='active',stripe_status='active',monthly_total_cents=4500;
   IF ev->>'type'='invoice.paid' THEN
    INSERT INTO invoices(user_id,subscription_id,stripe_invoice_id,amount_cents,status,invoice_date,paid_at)
    VALUES(uid,sid,iid,(ev#>>'{data,object,amount_paid}')::integer,'paid',current_date,now())
    ON CONFLICT(stripe_invoice_id) DO UPDATE SET status='paid',amount_cents=EXCLUDED.amount_cents;
   END IF;
  END LOOP;
  IF (SELECT count(*) FROM subscriptions WHERE stripe_subscription_id=stripeid)<>1 OR (SELECT count(*) FROM invoices WHERE stripe_invoice_id=iid)<>1 THEN RAISE EXCEPTION 'Repeated webhook sequence duplicated rows'; END IF;
  IF NOT EXISTS(SELECT 1 FROM invoices WHERE stripe_invoice_id=iid AND amount_cents=4500 AND status='paid') THEN RAISE EXCEPTION 'Paid invoice missing'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001',MESSAGE='rollback successful event replay';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM subscriptions WHERE id=sid) OR EXISTS(SELECT 1 FROM invoices WHERE stripe_invoice_id=iid) THEN RAISE EXCEPTION 'Replay fixture leaked'; END IF;
 RETURN jsonb_build_object('passed',true,'subscription_triggers',names,'insert_update',true,'live_shaped_events',3,'replayed_events',6,'rows_retained',0);
END $fn$;
REVOKE ALL ON FUNCTION public.payment_trigger_regression() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.payment_trigger_regression() TO service_role;

CREATE OR REPLACE FUNCTION public.cleanup_owner_refunded_test(_charge jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE s public.subscriptions; g public.founding_grants; customer text;
BEGIN
 customer:=CASE WHEN jsonb_typeof(_charge->'customer')='object' THEN _charge#>>'{customer,id}' ELSE _charge->>'customer' END;
 SELECT * INTO s FROM subscriptions WHERE id='00cca8da-fef8-4218-9cda-f672f1daa9d5' FOR UPDATE;
 IF NOT FOUND OR s.user_id<>'58b3d1cc-a4df-4e80-8826-9c1a2db6e5cc' OR s.stripe_subscription_id<>'sub_1UiP3ZD7AxvAjJGvkeDKTuxj' THEN RETURN jsonb_build_object('skipped','not_owner_test'); END IF;
 IF customer IS DISTINCT FROM s.stripe_customer_id OR _charge->>'livemode'<>'true' OR _charge->>'refunded'<>'true' OR coalesce((_charge->>'amount')::integer,0)<>4500 OR coalesce((_charge->>'amount_refunded')::integer,0)<>4500 THEN RETURN jsonb_build_object('skipped','not_full_owner_test_refund'); END IF;
 -- Require the refunded charge's invoice to belong to this exact subscription.
 IF NOT EXISTS(SELECT 1 FROM invoices WHERE subscription_id=s.id AND stripe_invoice_id=CASE WHEN jsonb_typeof(_charge->'invoice')='object' THEN _charge#>>'{invoice,id}' ELSE _charge->>'invoice' END) THEN RETURN jsonb_build_object('skipped','invoice_not_matched'); END IF;
 SELECT * INTO g FROM founding_grants WHERE reservation_id='e49d88b6-e1c3-482f-8d64-47edfd2e8b6d' AND founding_zip='33156' AND founding_number=1 FOR UPDATE;
 UPDATE contacts SET is_test=true WHERE user_id=s.user_id AND lower(email)='jdlewis3923@gmail.com';
 UPDATE visits SET is_sample=true WHERE subscription_id=s.id;
 UPDATE reservations SET is_test_row=true,status='canceled',founding=false,founding_number=NULL,founding_zip=NULL WHERE id='e49d88b6-e1c3-482f-8d64-47edfd2e8b6d';
 UPDATE subscriptions SET is_test=true,is_sample=true,status='canceled',stripe_status='canceled',canceled_at=now(),founding_grant_id=NULL,founding_rate_locked=false,founding_free_addon_first_visit=false WHERE id=s.id;
 UPDATE invoices SET status='refunded' WHERE subscription_id=s.id AND stripe_invoice_id=CASE WHEN jsonb_typeof(_charge->'invoice')='object' THEN _charge#>>'{invoice,id}' ELSE _charge->>'invoice' END;
 UPDATE message_queue SET status='cancelled',error='owner refunded test — no messages' WHERE contact_id IN(SELECT id FROM contacts WHERE user_id=s.user_id AND is_test) AND status IN ('queued','pending','retry');
 UPDATE sms_outbox SET status='cancelled',last_error='owner refunded test — no messages' WHERE status IN ('queued','retry','pending') AND (idempotency_key LIKE '%e49d88b6-e1c3-482f-8d64-47edfd2e8b6d%' OR idempotency_key LIKE '%00cca8da-fef8-4218-9cda-f672f1daa9d5%');
 IF g.id IS NOT NULL THEN
  INSERT INTO founding_audit(grant_id,subscription_id,event,reason,detail) VALUES(g.id,s.id,'test_refund_released','Owner approved release of test-only founding spot',jsonb_build_object('charge_id',_charge->>'id','zip','33156','number',1,'grant_snapshot',to_jsonb(g)));
  DELETE FROM founding_grants WHERE id=g.id;
 END IF;
 RETURN jsonb_build_object('cleaned',true,'spot_released',g.id IS NOT NULL,'subscription_id',s.id);
END $fn$;
REVOKE ALL ON FUNCTION public.cleanup_owner_refunded_test(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_owner_refunded_test(jsonb) TO service_role;