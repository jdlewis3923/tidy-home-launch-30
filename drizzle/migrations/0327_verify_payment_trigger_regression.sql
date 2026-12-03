DO $verify$
DECLARE result jsonb;
BEGIN
 result:=public.payment_trigger_regression();
 IF result->>'passed' IS DISTINCT FROM 'true' OR result->>'rows_retained' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Payment trigger regression failed: %', result; END IF;
 RAISE NOTICE 'Payment trigger regression passed: %',result;
END $verify$;