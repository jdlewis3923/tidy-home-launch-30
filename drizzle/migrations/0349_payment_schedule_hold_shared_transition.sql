CREATE OR REPLACE FUNCTION public.set_payment_schedule_hold(_subscription uuid, _hold boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF _hold THEN UPDATE public.subscriptions SET payment_schedule_hold=true,status='paused',pause_collection='void' WHERE id=_subscription AND NOT payment_schedule_hold;
 ELSE UPDATE public.subscriptions SET payment_schedule_hold=false,status='active',pause_collection=NULL,paused_until=NULL,schedule_resume_on=(now() AT TIME ZONE 'America/New_York')::date WHERE id=_subscription AND payment_schedule_hold; END IF;
END $$;
REVOKE ALL ON FUNCTION public.set_payment_schedule_hold(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_payment_schedule_hold(uuid,boolean) TO service_role;
CREATE OR REPLACE FUNCTION public.payment_pause_tick() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s record; paused int:=0; resumed int:=0; today date:=(now() AT TIME ZONE 'America/New_York')::date;
BEGIN
 FOR s IN SELECT sub.id,sub.user_id,min(inv.stripe_invoice_id) AS stripe_invoice_id FROM public.subscriptions sub JOIN public.invoices inv ON inv.subscription_id=sub.id AND inv.status='failed' WHERE sub.status='active' AND NOT sub.is_test AND inv.invoice_date<=today-7 AND NOT EXISTS(SELECT 1 FROM public.invoices p WHERE p.subscription_id=sub.id AND p.status='paid' AND p.invoice_date>=inv.invoice_date) GROUP BY sub.id,sub.user_id LOOP
 IF public.subscription_jobber_owned(s.id) THEN PERFORM public.set_payment_schedule_hold(s.id,true);
 ELSE UPDATE public.visits SET status='blocked',lifecycle_reason='payment_failed' WHERE subscription_id=s.id AND status='scheduled' AND visit_date>=today; END IF;
 PERFORM public.sched_customer_notice(s.user_id,'payment_paused','Visits paused — payment issue','Your upcoming visits are on hold until your payment succeeds. Update your card in your account.','payment-paused-'||s.stripe_invoice_id,NULL,NULL,now()+interval '7 days');paused:=paused+1;
 END LOOP;
 FOR s IN SELECT sub.id,sub.user_id,sub.payment_schedule_hold FROM public.subscriptions sub WHERE NOT sub.is_test AND (sub.payment_schedule_hold OR EXISTS(SELECT 1 FROM public.visits v WHERE v.subscription_id=sub.id AND v.status='blocked' AND v.lifecycle_reason='payment_failed')) AND NOT EXISTS(SELECT 1 FROM public.invoices inv WHERE inv.subscription_id=sub.id AND inv.status='failed' AND NOT EXISTS(SELECT 1 FROM public.invoices p WHERE p.subscription_id=sub.id AND p.status='paid' AND p.invoice_date>=inv.invoice_date)) LOOP
 IF s.payment_schedule_hold THEN PERFORM public.set_payment_schedule_hold(s.id,false);
 ELSE UPDATE public.visits SET status='scheduled',lifecycle_reason=NULL WHERE subscription_id=s.id AND status='blocked' AND lifecycle_reason='payment_failed' AND visit_date>=today; END IF;
 PERFORM public.sched_customer_notice(s.user_id,'payment_resumed','You are back on the schedule','Your payment went through — your visits are back on the schedule.','payment-resumed-'||s.id||'-'||today,NULL,NULL,now()+interval '2 days');resumed:=resumed+1;
 END LOOP;
 RETURN jsonb_build_object('ok',true,'subs_paused',paused,'subs_resumed',resumed);
END $$;
REVOKE ALL ON FUNCTION public.payment_pause_tick() FROM PUBLIC,anon,authenticated;GRANT EXECUTE ON FUNCTION public.payment_pause_tick() TO service_role;