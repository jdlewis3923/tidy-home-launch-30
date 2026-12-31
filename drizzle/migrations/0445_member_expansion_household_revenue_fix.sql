DO $do$
DECLARE d text := pg_get_functiondef('public.member_expansion_metrics()'::regprocedure);
  a text := 'SELECT user_id, sum(monthly_total_cents) AS monthly, count(DISTINCT svc) AS services';
  b text := 'SELECT user_id, (SELECT sum(x.monthly_total_cents) FROM live x WHERE x.user_id=live.user_id) AS monthly, count(DISTINCT svc) AS services';
BEGIN
  IF position(a in d)=0 THEN RAISE EXCEPTION 'metrics definition changed'; END IF;
  EXECUTE replace(d,a,b);
END $do$;
ALTER POLICY "Admins read member expansion" ON public.member_expansion_log USING ((SELECT public.has_role((SELECT auth.uid()),'admin')));