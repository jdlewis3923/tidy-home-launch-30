-- Stage 2 (owner-approved Dec 26 2026): continuity + flexible scheduling. Minimal additions on the live scheduler.
ALTER TABLE public.customer_bookings
  ADD COLUMN IF NOT EXISTS backup_pro_user_id uuid,
  ADD COLUMN IF NOT EXISTS absence_preference text NOT NULL DEFAULT 'ask' CHECK (absence_preference IN ('ask','alternate','reschedule'));
ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS alternate_days text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS schedule_flexibility text CHECK (schedule_flexibility IN ('exact','flexible','any')),
  ADD COLUMN IF NOT EXISTS absence_preference text CHECK (absence_preference IN ('ask','alternate','reschedule'));

-- Pro availability beyond their recurring day claims. Recurring = preferred windows; flexible = open to extra visits; reserve = overflow/urgent cover.
-- A row is potential supply until confirmed_at is set by Customer Care; it never guarantees paid work.
CREATE TABLE IF NOT EXISTS public.pro_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pro_user_id uuid NOT NULL,
  service public.service_type NOT NULL,
  kind text NOT NULL CHECK (kind IN ('recurring','flexible','reserve')),
  weekday smallint NOT NULL CHECK (weekday BETWEEN 1 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL CHECK (end_time > start_time),
  zips text[] NOT NULL DEFAULT '{}',
  note text,
  active boolean NOT NULL DEFAULT true,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pro_availability_lookup ON public.pro_availability (service, weekday) WHERE active;
ALTER TABLE public.pro_availability ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pro manages own availability" ON public.pro_availability;
CREATE POLICY "pro manages own availability" ON public.pro_availability FOR ALL TO authenticated
  USING (pro_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (pro_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));
-- Pros may not self-confirm: confirmed_at is set only by an admin.
CREATE OR REPLACE FUNCTION public.pro_availability_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    IF TG_OP = 'INSERT' THEN NEW.confirmed_at := NULL;
    ELSIF NEW.confirmed_at IS DISTINCT FROM OLD.confirmed_at OR NEW.start_time <> OLD.start_time OR NEW.end_time <> OLD.end_time OR NEW.weekday <> OLD.weekday THEN
      NEW.confirmed_at := NULL;
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS pro_availability_guard ON public.pro_availability;
CREATE TRIGGER pro_availability_guard BEFORE INSERT OR UPDATE ON public.pro_availability FOR EACH ROW EXECUTE FUNCTION public.pro_availability_guard();

-- Member day requests use the existing customer_waitlist_join (kind day + window); Workforce counts them as demand gaps.

-- Member: what happens if their regular Pro is unavailable.
CREATE OR REPLACE FUNCTION public.customer_set_absence_preference(_service public.service_type, _pref text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE uid uuid := auth.uid(); n int;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
  IF _pref NOT IN ('ask','alternate','reschedule') THEN RAISE EXCEPTION 'invalid_preference'; END IF;
  UPDATE public.customer_bookings SET absence_preference = _pref, updated_at = now() WHERE user_id = uid AND service = _service AND status = 'active';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN jsonb_build_object('ok', n > 0);
END $function$;
REVOKE ALL ON FUNCTION public.customer_set_absence_preference(public.service_type, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_set_absence_preference(public.service_type, text) TO authenticated;

-- Admin: set the backup Pro for one member-service (the regular Pro stays on the booking's day claim).
CREATE OR REPLACE FUNCTION public.admin_set_booking_backup(_booking uuid, _pro uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE b public.customer_bookings; regular uuid;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO b FROM public.customer_bookings WHERE id = _booking;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  SELECT pro_user_id INTO regular FROM public.pro_day_claims WHERE id = b.claim_id;
  IF _pro IS NOT NULL AND _pro = regular THEN RAISE EXCEPTION 'backup_is_regular'; END IF;
  IF _pro IS NOT NULL AND NOT (b.service = ANY(public.sched_pro_services(_pro))) THEN RAISE EXCEPTION 'not_qualified'; END IF;
  UPDATE public.customer_bookings SET backup_pro_user_id = _pro, updated_at = now() WHERE id = _booking;
  RETURN jsonb_build_object('ok', true);
END $function$;
REVOKE ALL ON FUNCTION public.admin_set_booking_backup(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_booking_backup(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.pro_claim_day(_service service_type, _zip text, _weekday integer, _start text, _end text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := public.sched_me_pro(); cu int; st time; en time; act boolean; c public.pro_day_claims; f record; fr uuid;
BEGIN
  IF _weekday NOT BETWEEN 1 AND 6 THEN RAISE EXCEPTION 'no_sunday'; END IF;
  IF NOT (_service = ANY(public.sched_pro_services(uid))) THEN RAISE EXCEPTION 'not_your_service'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.service_days WHERE service = _service AND zip = _zip AND weekday = _weekday AND active AND close_effective IS NULL) THEN RAISE EXCEPTION 'not_served'; END IF;
  SELECT weekday INTO cu FROM public.pro_catchup_days WHERE pro_user_id = uid;
  IF cu IS NULL THEN RAISE EXCEPTION 'catchup_required'; END IF;
  IF cu = _weekday THEN RAISE EXCEPTION 'catchup_conflict'; END IF;
  st := _start::time; en := _end::time;
  IF st < time '08:00' OR en > time '18:00' OR en - st < interval '4 hours' THEN RAISE EXCEPTION 'hours_invalid'; END IF;
  IF NOT public.sched_custom_hours_allowed(_service) THEN
    SELECT * INTO f FROM public.sched_full_day(_service);
    IF st <> f.start_t OR en <> f.end_t THEN RAISE EXCEPTION 'full_day_required'; END IF;
  END IF;
  -- Stage 2: one Pro cannot commit the same hours to two services.
  IF EXISTS (SELECT 1 FROM public.pro_day_claims x WHERE x.pro_user_id = uid AND x.weekday = _weekday AND x.service <> _service
               AND x.status IN ('active','pending','dropping') AND x.start_time < en AND x.end_time > st) THEN
    RAISE EXCEPTION 'overlaps_other_service';
  END IF;
  fr := public.sched_first_right_open(_service, _zip, _weekday);
  IF fr IS NOT NULL AND fr <> uid THEN RAISE EXCEPTION 'first_right_held'; END IF;
  act := public.sched_pro_active(uid);
  BEGIN
    INSERT INTO public.pro_day_claims (pro_user_id, service, zip, weekday, start_time, end_time, status, activated_at)
    VALUES (uid, _service, _zip, _weekday, st, en, CASE WHEN act THEN 'active' ELSE 'pending' END, CASE WHEN act THEN now() END)
    RETURNING * INTO c;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'taken';
  END;
  UPDATE public.sched_first_right SET status = 'accepted', responded_at = now() WHERE service = _service AND zip = _zip AND weekday = _weekday AND pro_user_id = uid AND status = 'offered';
  IF act THEN
    PERFORM public.sched_waitlist_offer(_service, _zip);
  ELSE
    PERFORM public.sched_alert('schedule_pending_claim', format('Pending claim: %s %s in %s', public.sched_svc_label(_service), public.sched_day_name(_weekday), _zip),
      format('%s claimed it but is not active yet. It goes live automatically at stage 7.', public.sched_pro_first_name(uid)), 'action', '/admin/calendar', 'pending-' || c.id);
  END IF;
  RETURN jsonb_build_object('ok', true, 'claim_id', c.id, 'status', c.status);
END $function$;

CREATE OR REPLACE FUNCTION public.sched_day_loss(_claim uuid, _effective date, _reason text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE c public.pro_day_claims; b public.customer_bookings; n int := 0;
BEGIN
  UPDATE public.pro_day_claims SET status = 'dropping', drop_effective = _effective, drop_reason = _reason
   WHERE id = _claim AND status IN ('active','pending','dropping') RETURNING * INTO c;
  IF NOT FOUND THEN RETURN 0; END IF;
  FOR b IN SELECT * FROM public.customer_bookings WHERE claim_id = _claim AND status = 'active' LOOP
    n := n + 1;
    INSERT INTO public.reschedule_items (booking_id, claim_id, kind, reason, details, dedupe_key)
    VALUES (b.id, _claim, 'day_loss', _reason, jsonb_build_object('effective', _effective, 'user_id', b.user_id, 'service', b.service, 'zip', b.zip, 'weekday', b.weekday),
            'dayloss-' || b.id || '-' || _claim) ON CONFLICT (dedupe_key) DO NOTHING;
    -- Stage 2: Tidy, not the member, solves the change. Customer Care proposes a new regular Pro (the backup first) or day options.
    UPDATE public.reschedule_items SET details = details || jsonb_build_object('backup_pro_user_id', b.backup_pro_user_id,
        'backup_first_name', public.sched_pro_first_name(b.backup_pro_user_id), 'absence_preference', b.absence_preference,
        'next_step', 'Customer Care proposes a new regular Pro (backup first) or day options and confirms with the member. Nothing changes until the member agrees.')
     WHERE dedupe_key = 'dayloss-' || b.id || '-' || _claim;
    PERFORM public.sched_customer_notice(b.user_id, 'day_change_needed', 'Your Tidy schedule is changing',
      format('From %s your current %s %s day is changing. Tidy Customer Care will contact you with your options for a regular Pro and day. Nothing changes until you choose.', public.sched_fmt(_effective), public.sched_day_name(b.weekday), public.sched_svc_label(b.service)),
      'dayloss-' || b.id || '-' || _claim, NULL,
      format('Tidy: from %s your %s %s day is changing. Tidy Customer Care will reach out with your options. Nothing changes until you choose. — Tidy Customer Care', public.sched_fmt(_effective), public.sched_day_name(b.weekday), public.sched_svc_label(b.service)),
      (_effective::timestamp) AT TIME ZONE 'America/New_York');
  END LOOP;
  IF n > 0 THEN
    PERFORM public.sched_alert('schedule_day_loss', format('Customer Care: %s members need a new regular Pro or day (%s, %s)', n, public.sched_svc_label(c.service), c.zip),
      format('%s %s in %s ends %s (%s). Affected customers are listed in Reschedules.', public.sched_svc_label(c.service), public.sched_day_name(c.weekday), c.zip, public.sched_fmt(_effective), _reason),
      'action', '/admin/reschedules', 'dayloss-' || _claim || '-' || _effective);
  END IF;
  RETURN n;
END $function$;

CREATE OR REPLACE FUNCTION public.sched_options(_user uuid, _s service_type)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE sub public.subscriptions; ln jsonb; cad text; sz smallint; v_zip text; budget numeric; bk public.customer_bookings;
        c public.pro_day_claims; w text; fd date; wins jsonb; opts jsonb := '[]'::jsonb; t record;
BEGIN
  SELECT s.* INTO sub FROM public.subscriptions s
   WHERE s.user_id = _user AND s.status = 'active' AND s.plan_lines @> jsonb_build_array(jsonb_build_object('service', _s::text))
   ORDER BY s.created_at DESC LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'no_plan'); END IF;
  SELECT x INTO ln FROM jsonb_array_elements(sub.plan_lines) x WHERE x->>'service' = _s::text LIMIT 1;
  cad := coalesce(ln->>'cadence', 'monthly'); sz := NULLIF(ln->>'size_tier','')::smallint;
  SELECT p.zip INTO v_zip FROM public.profiles p WHERE p.user_id = _user;
  IF v_zip IS NULL THEN SELECT r.zip INTO v_zip FROM public.reservations r WHERE r.user_id = _user ORDER BY r.created_at DESC LIMIT 1; END IF;
  v_zip := left(coalesce(v_zip, ''), 5);
  budget := public.sched_budget(_s, sz, public.sched_std_kind(_s));
  SELECT * INTO bk FROM public.customer_bookings cb WHERE cb.subscription_id = sub.id AND cb.service = _s AND cb.status = 'active';
  FOR c IN SELECT * FROM public.pro_day_claims pc WHERE pc.service = _s AND pc.zip = v_zip AND pc.status = 'active' ORDER BY pc.weekday LOOP
    CONTINUE WHEN NOT public.sched_pro_active(c.pro_user_id);
    wins := '[]'::jsonb;
    IF NOT EXISTS (SELECT 1 FROM public.sched_waitlist q WHERE q.service = _s AND q.zip = v_zip AND q.status = 'offered'
                     AND q.hold_until > now() AND q.offer_weekday = c.weekday AND q.user_id <> _user) THEN
      FOREACH w IN ARRAY public.sched_windows(_s) LOOP
        fd := public.sched_first_date(c.id, cad, w, budget, bk.id);
        IF fd IS NOT NULL THEN
          SELECT * INTO t FROM public.sched_window_times(_s, w);
          wins := wins || jsonb_build_object('key', w, 'label', t.label, 'first_date', fd);
        END IF;
      END LOOP;
    END IF;
    opts := opts || jsonb_build_object('weekday', c.weekday, 'day', public.sched_day_name(c.weekday), 'claim_id', c.id,
      'pro_first_name', public.sched_pro_first_name(c.pro_user_id), 'full', jsonb_array_length(wins) = 0, 'windows', wins);
  END LOOP;
  RETURN jsonb_build_object('service', _s, 'zip', v_zip, 'cadence', cad, 'size_tier', sz, 'budget_hours', budget, 'subscription_id', sub.id,
    'launch_date', public.sched_launch_date(_s),
    'booking', CASE WHEN bk.id IS NULL THEN NULL ELSE jsonb_build_object('id', bk.id, 'weekday', bk.weekday, 'day', public.sched_day_name(bk.weekday),
        'window', bk.window_key, 'first_visit_date', bk.first_visit_date,
        'pro_first_name', (SELECT public.sched_pro_first_name(pc.pro_user_id) FROM public.pro_day_claims pc WHERE pc.id = bk.claim_id),
        'losing_day', (SELECT pc.drop_effective FROM public.pro_day_claims pc WHERE pc.id = bk.claim_id AND pc.status = 'dropping')) END,
    'options', opts,
    'request_weekdays', (SELECT coalesce(jsonb_agg(sd.weekday ORDER BY sd.weekday), '[]'::jsonb) FROM (SELECT DISTINCT d.weekday FROM public.service_days d
        WHERE d.service = _s AND d.zip = v_zip AND d.active AND d.close_effective IS NULL
          AND NOT EXISTS (SELECT 1 FROM public.pro_day_claims pc WHERE pc.service = _s AND pc.zip = v_zip AND pc.weekday = d.weekday AND pc.status = 'active' AND public.sched_pro_active(pc.pro_user_id))) sd),
    'absence_preference', CASE WHEN bk.id IS NULL THEN NULL ELSE bk.absence_preference END,
    'waitlist', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'kind', q.kind, 'weekday', q.weekday, 'window', q.window_key, 'status', q.status,
        'offer_weekday', q.offer_weekday, 'hold_until', q.hold_until, 'founding_hold_until', q.founding_hold_until)), '[]'::jsonb)
       FROM public.sched_waitlist q WHERE q.user_id = _user AND q.service = _s AND q.status IN ('waiting','offered')));
END $function$;

-- Flexible windows: Pros may claim partial days (4 h minimum) once two Pros are active for a service.
INSERT INTO public.sched_config (key, value) VALUES ('custom_hours_enabled', 'true')
ON CONFLICT (key) DO UPDATE SET value = 'true', updated_at = now();
