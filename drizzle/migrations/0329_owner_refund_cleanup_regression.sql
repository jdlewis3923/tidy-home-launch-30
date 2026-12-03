DO $patch$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.cleanup_owner_refunded_test(jsonb)'::regprocedure);
 d:=replace(d,'UPDATE sms_outbox SET status=''cancelled''','UPDATE sms_outbox SET status=''canceled''');
 d:=replace(d,'status=''canceled'',founding=false,founding_number=NULL,founding_zip=NULL','status=''canceled''');
 EXECUTE d;
END $patch$;
CREATE OR REPLACE FUNCTION public.owner_refund_cleanup_regression()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $fn$
DECLARE s public.subscriptions; result jsonb; charge jsonb; had_spot boolean;
BEGIN
 IF NOT public.is_service_caller() AND NOT coalesce(public.has_role(auth.uid(),'admin'),false) THEN RAISE EXCEPTION 'admin only' USING ERRCODE='42501'; END IF;
 SELECT * INTO s FROM subscriptions WHERE id='00cca8da-fef8-4218-9cda-f672f1daa9d5';
 IF NOT FOUND THEN RAISE EXCEPTION 'Owner refund regression fixture missing'; END IF;
 SELECT EXISTS(SELECT 1 FROM founding_grants WHERE reservation_id='e49d88b6-e1c3-482f-8d64-47edfd2e8b6d') INTO had_spot;
 charge:=jsonb_build_object('id','ch_rollback_regression','customer',s.stripe_customer_id,'livemode',true,'refunded',true,'amount',4500,'amount_refunded',4500,'invoice','in_wrong_fixture');
 BEGIN
  result:=cleanup_owner_refunded_test(charge);
  IF result->>'skipped' IS DISTINCT FROM 'invoice_not_matched' THEN RAISE EXCEPTION 'Wrong invoice was accepted'; END IF;
  result:=cleanup_owner_refunded_test(charge||jsonb_build_object('verified_subscription_id',s.stripe_subscription_id));
  IF result->>'cleaned' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Exact owner refund cleanup failed'; END IF;
  IF EXISTS(SELECT 1 FROM founding_grants WHERE reservation_id='e49d88b6-e1c3-482f-8d64-47edfd2e8b6d') THEN RAISE EXCEPTION 'Test spot not released'; END IF;
  IF NOT EXISTS(SELECT 1 FROM subscriptions WHERE id=s.id AND is_test AND is_sample AND status='canceled') THEN RAISE EXCEPTION 'Test subscription not canceled'; END IF;
  result:=cleanup_owner_refunded_test(charge||jsonb_build_object('verified_subscription_id',s.stripe_subscription_id));
  IF result->>'cleaned' IS DISTINCT FROM 'true' OR result->>'spot_released' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Repeated refund not idempotent'; END IF;
  RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback owner cleanup regression';
 EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
 END;
 IF (SELECT status FROM subscriptions WHERE id=s.id) IS DISTINCT FROM s.status THEN RAISE EXCEPTION 'Owner state leaked from regression'; END IF;
 IF had_spot IS DISTINCT FROM EXISTS(SELECT 1 FROM founding_grants WHERE reservation_id='e49d88b6-e1c3-482f-8d64-47edfd2e8b6d') THEN RAISE EXCEPTION 'Founder release leaked from regression'; END IF;
 RETURN jsonb_build_object('passed',true,'wrong_invoice_blocked',true,'duplicate_safe',true,'rolled_back',true);
END $fn$;
REVOKE ALL ON FUNCTION public.owner_refund_cleanup_regression() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.owner_refund_cleanup_regression() TO authenticated,service_role;
DO $verify$ BEGIN PERFORM public.owner_refund_cleanup_regression(); END $verify$;