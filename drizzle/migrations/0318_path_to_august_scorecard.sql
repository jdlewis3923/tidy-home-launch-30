CREATE TABLE public.path_targets (
  month date PRIMARY KEY,
  target_active integer NOT NULL,
  target_profit_cents integer NOT NULL,
  quit_rule boolean NOT NULL DEFAULT false
);
GRANT SELECT ON public.path_targets TO authenticated;
GRANT ALL ON public.path_targets TO service_role;
ALTER TABLE public.path_targets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read path targets" ON public.path_targets FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
INSERT INTO public.path_targets VALUES
 ('2026-12-01',6,-20000,false),('2027-01-01',20,140000,false),('2027-02-01',42,-200000,false),('2027-03-01',65,110000,false),
 ('2027-04-01',87,510000,false),('2027-05-01',98,960000,true),('2027-06-01',105,1050000,true),('2027-07-01',113,1150000,true);

CREATE OR REPLACE FUNCTION public.admin_path_to_august()
RETURNS TABLE(month date, target_active int, target_profit_cents int, quit_rule boolean, actual_active int,
  revenue_cents bigint, pro_pay_cents bigint, fixed_cents int, other_cost_cents bigint, actual_profit_cents bigint, is_future boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'admin only'; END IF;
  RETURN QUERY
  SELECT t.month, t.target_active, t.target_profit_cents, t.quit_rule,
    (SELECT count(*)::int FROM subscriptions s WHERE coalesce(s.is_test,false)=false
       AND s.created_at < least((t.month + interval '1 month'), now())
       AND (s.status='active' OR (s.canceled_at IS NOT NULL AND s.canceled_at >= least((t.month + interval '1 month'), now())))),
    r.rev, p.pay, 110000, c.cost,
    r.rev - p.pay - 110000 - c.cost,
    t.month > now()::date
  FROM path_targets t
  CROSS JOIN LATERAL (SELECT coalesce(sum(i.amount_cents),0)::bigint rev FROM invoices i
     WHERE i.status='paid' AND coalesce(i.paid_at::date, i.invoice_date) >= t.month AND coalesce(i.paid_at::date, i.invoice_date) < (t.month + interval '1 month')::date) r
  CROSS JOIN LATERAL (SELECT coalesce(sum(l.pay_cents),0)::bigint pay FROM pro_pay_lines l
     WHERE coalesce(l.is_test,false)=false AND l.status <> 'void' AND l.week_start >= t.month AND l.week_start < (t.month + interval '1 month')::date) p
  CROSS JOIN LATERAL (SELECT coalesce(sum(e.amount_cents),0)::bigint cost FROM cost_entries e
     WHERE e.category IN ('marketing','other') AND e.spent_on >= t.month AND e.spent_on < (t.month + interval '1 month')::date) c
  ORDER BY t.month;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_path_to_august() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_path_to_august() TO authenticated;