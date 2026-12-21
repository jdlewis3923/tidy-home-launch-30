INSERT INTO public.app_settings(key, value) VALUES ('car_capacity', '{"washes_per_saturday": 8, "saturdays_per_month": 4}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Washes a month one reservation asks for: Shine Wash = 2, Car Wash Add-On = 1 or 2.
CREATE OR REPLACE FUNCTION public.car_washes_needed(_services text[], _quote jsonb)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN 'detailing' = ANY(coalesce(_services, '{}')) THEN 2
    ELSE least(2, coalesce(nullif(regexp_replace(coalesce(_quote->>'carWashes', ''), '\D', '', 'g'), '')::int, 0)) END
$$;

CREATE OR REPLACE FUNCTION public.car_capacity_cap()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT greatest(coalesce((value->>'washes_per_saturday')::int, 8), 0) * greatest(coalesce((value->>'saturdays_per_month')::int, 4), 0)
                     FROM public.app_settings WHERE key = 'car_capacity'), 32)
$$;

-- Washes a month already held: open reservations (not on the priority list) plus active/paused members. Tests never count.
CREATE OR REPLACE FUNCTION public.car_capacity_used(_exclude uuid DEFAULT NULL)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(sum(w), 0)::int FROM (
    SELECT public.car_washes_needed(r.services, r.quote) AS w
      FROM public.reservations r
     WHERE r.status IN ('reserved', 'invited') AND NOT r.is_test_row AND NOT r.car_waiting
       AND NOT ('detailing' = ANY(r.waitlist_services)) AND r.id IS DISTINCT FROM _exclude
    UNION ALL
    SELECT (CASE WHEN 'detailing' = ANY(s.services::text[]) THEN 2 ELSE 0 END)
           + coalesce(substring(s.car_wash_key from '_x(\d)$')::int, 0)
      FROM public.subscriptions s
     WHERE s.status::text IN ('active', 'paused') AND NOT coalesce(s.is_test, false) AND NOT coalesce(s.is_sample, false)
  ) x
$$;

CREATE OR REPLACE FUNCTION public.car_capacity_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE cap int; used int;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  cap := public.car_capacity_cap(); used := public.car_capacity_used(NULL);
  RETURN jsonb_build_object('cap', cap, 'used', used, 'full', used >= cap,
    'waiting', (SELECT count(*) FROM public.reservations WHERE status <> 'canceled' AND NOT is_test_row AND 'detailing' = ANY(waitlist_services)),
    'settings', (SELECT value FROM public.app_settings WHERE key = 'car_capacity'));
END $$;
REVOKE ALL ON FUNCTION public.car_capacity_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.car_capacity_status() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.car_capacity_used(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.car_capacity_cap() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.car_capacity_used(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.car_capacity_cap() TO service_role;

-- When car care is full, the car part of a reservation goes to the priority list (waitlist_services + car_waiting).
CREATE OR REPLACE FUNCTION public.reservation_car_capacity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE need int; old_need int := 0; was_listed boolean := false;
BEGIN
  IF NEW.status <> 'reserved' OR NEW.is_test_row THEN RETURN NEW; END IF;
  need := public.car_washes_needed(NEW.services, NEW.quote);
  IF TG_OP = 'UPDATE' THEN
    old_need := public.car_washes_needed(OLD.services, OLD.quote);
    was_listed := 'detailing' = ANY(OLD.waitlist_services);
  END IF;
  IF need = 0 THEN
    NEW.waitlist_services := array_remove(NEW.waitlist_services, 'detailing');
    IF was_listed THEN NEW.car_waiting := false; END IF;
    RETURN NEW;
  END IF;
  -- A reservation that already holds its washes keeps them.
  IF TG_OP = 'UPDATE' AND old_need >= need AND NOT was_listed AND NOT OLD.car_waiting THEN
    NEW.waitlist_services := array_remove(NEW.waitlist_services, 'detailing');
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('tidy_car_capacity'));
  IF public.car_capacity_used(NEW.id) + need > public.car_capacity_cap() THEN
    IF NOT ('detailing' = ANY(NEW.waitlist_services)) THEN NEW.waitlist_services := NEW.waitlist_services || 'detailing'::text; END IF;
    NEW.car_waiting := true;
  ELSE
    NEW.waitlist_services := array_remove(NEW.waitlist_services, 'detailing');
    IF was_listed THEN NEW.car_waiting := false; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_reservation_car_capacity ON public.reservations;
CREATE TRIGGER trg_reservation_car_capacity BEFORE INSERT OR UPDATE OF services, quote, waitlist_services ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION public.reservation_car_capacity();

-- Conversion: a car part on the priority list waits; a car-only reservation on the list cannot convert.
CREATE OR REPLACE FUNCTION public.reservation_car_gate() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE has_car boolean; has_home boolean;
BEGIN
  IF NEW.status NOT IN ('invited','converted') OR NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  has_car := 'detailing' = ANY(coalesce(NEW.services, '{}')) OR coalesce(NEW.quote->>'carWashes','') NOT IN ('','0','false','null');
  has_home := EXISTS (SELECT 1 FROM unnest(coalesce(NEW.services, '{}')) s WHERE s IN ('cleaning','lawn'));
  IF has_car AND NOT public.launch_conversion_open('car') THEN
    IF NOT has_home THEN
      RAISE EXCEPTION 'car_care_conversion_not_open' USING ERRCODE = '23514', DETAIL = 'Car care has no date yet; this reservation waits.';
    END IF;
    NEW.car_waiting := true;
  END IF;
  IF has_car AND 'detailing' = ANY(coalesce(NEW.waitlist_services, '{}')) THEN
    IF NOT has_home THEN
      RAISE EXCEPTION 'car_care_full' USING ERRCODE = '23514', DETAIL = 'Car care is full; this reservation is on the priority list.';
    END IF;
    NEW.car_waiting := true;
  END IF;
  RETURN NEW;
END $$;