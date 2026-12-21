CREATE INDEX IF NOT EXISTS car_detail_orders_subscription_idx ON public.car_detail_orders (subscription_id);
CREATE INDEX IF NOT EXISTS car_detail_orders_visit_idx ON public.car_detail_orders (visit_id);
DROP POLICY car_detail_orders_read_own ON public.car_detail_orders;
CREATE POLICY car_detail_orders_read_own ON public.car_detail_orders FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));