-- Shine Wash is the only car plan (owner, 21 Dec 2026): 2 washes a month; Full Detail is a one-time order.

CREATE OR REPLACE FUNCTION public.sched_dates(_s service_type, _cadence text, _first date, _until date, _max integer)
 RETURNS SETOF date
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE n int := 0; d date; k int := 0; ms date; o int; offs int[];
BEGIN
  IF _s::text <> 'detailing' AND _cadence IN ('weekly','biweekly') THEN
    d := _first;
    WHILE d <= _until AND n < _max LOOP
      RETURN NEXT d; n := n + 1;
      d := d + CASE WHEN _cadence = 'weekly' THEN 7 ELSE 14 END;
    END LOOP;
    RETURN;
  END IF;
  -- Shine Wash: two washes a month, two weeks apart.
  offs := CASE WHEN _s::text = 'detailing' THEN ARRAY[0,14] ELSE ARRAY[0] END;
  LOOP
    ms := public.sched_month_anchor(_first, k);
    EXIT WHEN ms > _until OR n >= _max OR k > 240;
    FOREACH o IN ARRAY offs LOOP
      d := ms + o;
      IF d <= _until AND n < _max THEN RETURN NEXT d; n := n + 1; END IF;
    END LOOP;
    k := k + 1;
  END LOOP;
END $function$;

CREATE OR REPLACE FUNCTION public.sched_visits_per_week(_s text, _cadence text)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'extensions'
AS $function$
  -- Shine Wash: 24 washes a year.
  SELECT CASE WHEN _s = 'detailing' THEN 0.46
    ELSE CASE lower(coalesce(_cadence,'monthly')) WHEN 'weekly' THEN 1 WHEN 'biweekly' THEN 0.5 ELSE 0.23 END END
$function$;

CREATE OR REPLACE FUNCTION public.sched_item_load(_i jsonb, OUT service text, OUT zip text, OUT hours numeric, OUT visits numeric)
 RETURNS record
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s text := _i->>'service'; sz smallint := CASE WHEN (_i->>'size') ~ '^\d+$' THEN (_i->>'size')::smallint END; v numeric;
BEGIN
  service := s; zip := left(_i->>'zip', 5);
  v := public.sched_visits_per_week(s, _i->>'cadence');
  hours := v * public.sched_budget(s::public.service_type, sz, public.sched_std_kind(s::public.service_type));
  visits := v;
  RETURN;
END $function$;

CREATE OR REPLACE FUNCTION public.sched_generate_booking(_b uuid, _until date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b public.customer_bookings; sub public.subscriptions; ln jsonb; sz smallint; cad text; surch boolean; kind text; pay int; xpay int;
        d date; idx int := 0; made int := 0; stop date; today date := public.sched_today();
BEGIN
  SELECT * INTO b FROM public.customer_bookings WHERE id = _b AND status = 'active';
  IF NOT FOUND THEN RETURN 0; END IF;
  SELECT * INTO sub FROM public.subscriptions WHERE id = b.subscription_id;
  IF sub.status::text <> 'active' THEN RETURN 0; END IF;
  SELECT x INTO ln FROM jsonb_array_elements(sub.plan_lines) x WHERE x->>'service' = b.service::text LIMIT 1;
  sz := NULLIF(ln->>'size_tier','')::smallint; cad := coalesce(ln->>'cadence', b.cadence); surch := coalesce((ln->>'surcharge_applied')::boolean, false);
  stop := CASE WHEN sub.cancel_at_period_end AND sub.next_billing_date IS NOT NULL THEN least(_until, sub.next_billing_date - 1) ELSE _until END;
  kind := public.sched_std_kind(b.service);
  pay := coalesce(public.contractor_visit_pay_cents(b.service::text, sz, cad, NULL, surch, kind), NULLIF(ln->>'contractor_pay_cents','')::int);
  xpay := public.contractor_visit_pay_cents('cleaning', sz, 'monthly', NULL, surch, 'quarterly_deep_clean');
  FOR d IN SELECT public.sched_dates(b.service, b.cadence, b.first_visit_date, stop, 1000) LOOP
    IF d >= today AND d >= public.sched_launch_date(b.service) THEN
      IF b.service::text = 'cleaning' AND b.cadence = 'weekly' AND idx % 13 = 12 THEN
        IF public.sched_place_visit(_b, d, 'quarterly_deep_clean', xpay, false) THEN made := made + 1; END IF;
      ELSE
        IF public.sched_place_visit(_b, d, kind, pay, false) THEN made := made + 1; END IF;
      END IF;
    END IF;
    idx := idx + 1;
  END LOOP;
  -- Car care is Shine Wash only: washes. A Full Detail is a one-time order (car_detail_orders), never recurring.
  RETURN made;
END $function$;

-- One-time Full Detail orders.
CREATE TABLE public.car_detail_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  subscription_id uuid NOT NULL REFERENCES public.subscriptions(id),
  size smallint NOT NULL CHECK (size IN (1,2,3)),
  price_cents integer NOT NULL CHECK (price_cents > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','scheduled','completed','canceled','payment_failed')),
  stripe_invoice_id text,
  visit_id uuid REFERENCES public.visits(id) ON DELETE SET NULL,
  preferred_date date,
  is_test boolean NOT NULL DEFAULT false,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX car_detail_orders_user_idx ON public.car_detail_orders (user_id, created_at DESC);
CREATE INDEX car_detail_orders_open_idx ON public.car_detail_orders (status) WHERE status = 'paid';
GRANT SELECT ON public.car_detail_orders TO authenticated;
GRANT ALL ON public.car_detail_orders TO service_role;
ALTER TABLE public.car_detail_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY car_detail_orders_read_own ON public.car_detail_orders FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE TRIGGER car_detail_orders_updated_at BEFORE UPDATE ON public.car_detail_orders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- A paid Full Detail becomes its own car job with a car care Pro.
CREATE OR REPLACE FUNCTION public.schedule_car_detail_jobs(_cap_per_pro_day integer DEFAULT 8)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE o record; p record; c record; cand record; made int := 0; pay int; vid uuid; start_d date;
        today date := (now() AT TIME ZONE 'America/New_York')::date;
BEGIN
  FOR o IN SELECT * FROM public.car_detail_orders WHERE status = 'paid' AND visit_id IS NULL ORDER BY created_at LOOP
    BEGIN
      cand := NULL;
      start_d := greatest(coalesce(o.preferred_date, today + 2), today + 2);
      FOR cand IN
        SELECT dd::date AS day, psa.contractor_id AS pro
        FROM generate_series(start_d, start_d + 21, interval '1 day') dd
        CROSS JOIN public.pro_service_assignments psa
        WHERE psa.service = 'detailing' AND psa.active AND psa.contractor_id IS NOT NULL
          AND extract(dow FROM dd) <> 0
          AND (SELECT count(*) FROM public.visits z WHERE z.assigned_pro_id = psa.contractor_id AND z.visit_date = dd::date
                 AND z.status::text NOT IN ('canceled','skipped')) < _cap_per_pro_day
          AND NOT EXISTS (SELECT 1 FROM public.visits z WHERE z.assigned_pro_id = psa.contractor_id AND z.visit_date = dd::date
                 AND z.visit_kind = 'full_detail' AND z.status::text NOT IN ('canceled','skipped'))
        ORDER BY dd ASC
        LIMIT 1
      LOOP
        EXIT;
      END LOOP;
      IF cand.pro IS NULL THEN
        INSERT INTO public.admin_alerts (alert_type, level, category, title, body, action_label, action_url, dedupe_key, context)
        VALUES ('capacity_critical', 'critical', 'capacity', 'Full Detail ordered — no car care Pro has room',
          'A member paid for a one-time Full Detail and no car care Pro has an open day in the next three weeks. Assign a Pro or contact the member.',
          'Open car jobs', '/admin/entitlements', 'car-detail-unplaced-' || o.id::text, jsonb_build_object('order_id', o.id, 'is_test', o.is_test))
        ON CONFLICT (dedupe_key) DO NOTHING;
        CONTINUE;
      END IF;
      pay := public.contractor_visit_pay_cents('detailing', o.size, 'monthly', NULL, false, 'full_detail');
      SELECT first_name, address_line1, zip, gate_code INTO p FROM public.profiles WHERE user_id = o.user_id;
      SELECT * INTO c FROM public.car_wash_profiles WHERE subscription_id = o.subscription_id;
      INSERT INTO public.visits (user_id, subscription_id, service, service_type, visit_kind, visit_date, status, assigned_pro_id,
        contractor_pay_cents, size_tier, street, zip, customer_first_name, gate_code, parking_notes, access_notes)
      VALUES (o.user_id, o.subscription_id, 'detailing', 'detailing', 'full_detail', cand.day, 'scheduled', cand.pro,
        pay, o.size, p.address_line1, p.zip, p.first_name, coalesce(NULLIF(c.gate_code,''), p.gate_code),
        NULLIF(concat_ws(' · ', c.vehicle_color, c.vehicle_make, c.vehicle_model, c.parking_spot),''), NULLIF(c.access_note,''))
      RETURNING id INTO vid;
      UPDATE public.car_detail_orders SET status = 'scheduled', visit_id = vid WHERE id = o.id;
      PERFORM public.notify_member(o.user_id, 'car_detail_scheduled', 'Your full detail is scheduled',
        'Your full detail is on ' || to_char(cand.day, 'FMDay, FMMonth FMDD') || '. Please leave the vehicle in the driveway and accessible.',
        'cd-sched-' || o.id::text, vid, NULL);
      UPDATE public.admin_alerts SET resolved_at = now() WHERE dedupe_key = 'car-detail-unplaced-' || o.id::text AND resolved_at IS NULL;
      made := made + 1;
    EXCEPTION WHEN OTHERS THEN
      -- One order that cannot be placed never stops the rest of the tick.
      INSERT INTO public.admin_alerts (alert_type, level, category, title, body, action_label, action_url, dedupe_key, context)
      VALUES ('capacity_critical', 'critical', 'capacity', 'Full Detail ordered — could not be scheduled',
        'A paid one-time Full Detail could not be placed on the calendar: ' || SQLERRM, 'Open car jobs', '/admin/entitlements',
        'car-detail-unplaced-' || o.id::text, jsonb_build_object('order_id', o.id, 'is_test', o.is_test))
      ON CONFLICT (dedupe_key) DO NOTHING;
    END;
  END LOOP;
  RETURN made;
END $function$;
REVOKE ALL ON FUNCTION public.schedule_car_detail_jobs(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.schedule_car_detail_jobs(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.member_ops_tick()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE per text := to_char(now() AT TIME ZONE 'America/New_York', 'YYYY-MM');
        today date := (now() AT TIME ZONE 'America/New_York')::date;
        days_left int; e record; s record; expired int := 0; reminded int := 0; made int; details int := 0; alerts int := 0;
BEGIN
  -- 1. Bundle gifts never roll over.
  FOR e IN SELECT id, member_id FROM public.addon_entitlements WHERE type = 'bundle_monthly' AND period < per AND status = 'available' LOOP
    UPDATE public.addon_entitlements SET status = 'expired', expired_at = now() WHERE id = e.id;
    INSERT INTO public.entitlement_events (entitlement_id, member_id, event, reason) VALUES (e.id, e.member_id, 'expired', 'month ended unused');
    expired := expired + 1;
  END LOOP;
  -- 2. Grant this month's gifts.
  FOR s IN SELECT id FROM public.subscriptions WHERE status = 'active' LOOP
    PERFORM public.sync_member_entitlements(s.id, 'monthly grant');
  END LOOP;
  -- 3. Five days left: one reminder.
  days_left := (date_trunc('month', today) + interval '1 month')::date - today;
  IF days_left <= 5 THEN
    FOR e IN SELECT id, member_id FROM public.addon_entitlements WHERE type = 'bundle_monthly' AND period = per AND status = 'available' AND reminded_at IS NULL LOOP
      PERFORM public.notify_member(e.member_id, 'free_addon_reminder', 'Your free add-on expires soon',
        'Your free add-on for this month is still unused and expires at the end of the month. Pick one from your account.', 'ent-remind-' || e.id::text, NULL, e.id);
      UPDATE public.addon_entitlements SET reminded_at = now() WHERE id = e.id;
      INSERT INTO public.entitlement_events (entitlement_id, member_id, event, reason) VALUES (e.id, e.member_id, 'reminded', '5 days left in month');
      reminded := reminded + 1;
    END LOOP;
  END IF;
  -- 4. Car wash jobs.
  made := public.schedule_car_wash_jobs();
  -- 4b. One-time Full Detail jobs.
  details := public.schedule_car_detail_jobs();
  -- 5. Day-before car wash reminder.
  FOR e IN SELECT id, user_id, time_window FROM public.visits WHERE visit_kind = 'car_wash' AND visit_date = today + 1 AND status::text = 'scheduled' AND (subscription_id IS NULL OR NOT public.subscription_jobber_owned(subscription_id)) LOOP
    PERFORM public.notify_member(e.user_id, 'car_wash_reminder', 'Your car wash is tomorrow',
      'Your car wash is tomorrow' || coalesce(', ' || e.time_window, '') || '. Please leave the vehicle in the driveway and accessible.', 'cw-remind-' || e.id::text, e.id, NULL);
  END LOOP;
  -- 6. Unassigned car wash within 48 hours.
  FOR e IN SELECT id, visit_date, zip FROM public.visits WHERE visit_kind = 'car_wash' AND assigned_pro_id IS NULL
             AND status::text = 'scheduled' AND visit_date <= today + 2 LOOP
    INSERT INTO public.admin_alerts (alert_type, level, category, title, body, action_label, action_url, due_date, dedupe_key, context)
    VALUES ('capacity_critical', 'critical', 'capacity', 'Car wash has no car care Pro',
      'Car wash on ' || e.visit_date || ' in ' || coalesce(e.zip,'?') || ' has no car care Pro assigned.', 'Open car wash jobs', '/admin/entitlements', e.visit_date,
      'car-wash-unassigned-' || e.id::text, jsonb_build_object('visit_id', e.id))
    ON CONFLICT (dedupe_key) DO NOTHING;
    alerts := alerts + 1;
  END LOOP;
  UPDATE public.admin_alerts SET resolved_at = now()
   WHERE dedupe_key LIKE 'car-wash-unassigned-%' AND resolved_at IS NULL
     AND EXISTS (SELECT 1 FROM public.visits v WHERE 'car-wash-unassigned-' || v.id::text = dedupe_key AND (v.assigned_pro_id IS NOT NULL OR v.status::text <> 'scheduled'));
  RETURN jsonb_build_object('expired', expired, 'reminded', reminded, 'car_wash_jobs', made, 'car_detail_jobs', details, 'alerts', alerts);
END $function$;