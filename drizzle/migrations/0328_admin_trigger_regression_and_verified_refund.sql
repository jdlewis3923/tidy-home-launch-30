DO $patch$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.payment_trigger_regression()'::regprocedure);
 d:=replace(d, 'SELECT id INTO uid FROM auth.users', 'IF NOT public.is_service_caller() AND NOT coalesce(public.has_role(auth.uid(), ''admin''),false) THEN RAISE EXCEPTION ''admin only'' USING ERRCODE=''42501''; END IF;
 SELECT id INTO uid FROM auth.users');
 EXECUTE d;
 d:=pg_get_functiondef('public.cleanup_owner_refunded_test(jsonb)'::regprocedure);
 d:=replace(d, 'IF NOT EXISTS(SELECT 1 FROM invoices WHERE subscription_id=s.id AND stripe_invoice_id=', 'IF _charge->>''verified_subscription_id'' IS DISTINCT FROM s.stripe_subscription_id AND NOT EXISTS(SELECT 1 FROM invoices WHERE subscription_id=s.id AND stripe_invoice_id=');
 EXECUTE d;
END $patch$;
GRANT EXECUTE ON FUNCTION public.payment_trigger_regression() TO authenticated;