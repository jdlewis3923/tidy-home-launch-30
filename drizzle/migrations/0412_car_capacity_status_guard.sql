CREATE OR REPLACE FUNCTION public.car_capacity_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE cap int; used int;
BEGIN
  IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
  cap := public.car_capacity_cap(); used := public.car_capacity_used(NULL);
  RETURN jsonb_build_object('cap', cap, 'used', used, 'full', used >= cap,
    'waiting', (SELECT count(*) FROM public.reservations WHERE status <> 'canceled' AND NOT is_test_row AND 'detailing' = ANY(waitlist_services)),
    'settings', (SELECT value FROM public.app_settings WHERE key = 'car_capacity'));
END $$;
REVOKE ALL ON FUNCTION public.car_capacity_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.car_capacity_status() TO authenticated, service_role;