DO $patch$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.payment_trigger_regression()'::regprocedure);
 d:=regexp_replace(d,' SELECT string_agg\(format\(''%I=%I''.*?attname NOT IN \(''id'',''user_id'',''created_at''\);','', 'n');
 d:=replace(d, 'EXECUTE format(''UPDATE public.subscriptions SET %s WHERE id=$1'',assignments) USING sid;', 'UPDATE public.subscriptions SET services=services,status=status,assigned_pro_id=assigned_pro_id,preferred_pro_id=preferred_pro_id,rate_card_version=rate_card_version,car_wash_key=car_wash_key,plan_lines=plan_lines,jobber_job_ids=jobber_job_ids,cancel_at_period_end=cancel_at_period_end,next_billing_date=next_billing_date WHERE id=sid;');
 EXECUTE d;
END $patch$;
DO $verify$ BEGIN PERFORM public.payment_trigger_regression(); END $verify$;