-- REFERENCE ONLY. Applied directly to the Lovable Cloud database on 2026-12-23 (owner-approved deep-clean policy).
-- NOT a migration: do not move into supabase/migrations or drizzle/migrations (re-running would collide).
-- Every statement is CREATE OR REPLACE / IF NOT EXISTS, so it is safe to re-apply if a rebuild ever needs it.
-- Tested 2026-12-23 in rolled-back transactions: skip -> next cleaning upgraded with bonus pay ($116 Size 1),
-- repeat skip carries again, none left -> booking.deep_clean_pending = true; Estate deep clean on a paired team
-- books 4.5 h per Pro. Per-Pro pay split for paired visits uses the existing Estate Plus code path (total / 2).
-- Quarterly deep-clean upgrade: carry-over when skipped, Pro bonus, 2-Pro Estate deep cleans (owner decision 2026-12-23)
ALTER TABLE public.customer_bookings ADD COLUMN IF NOT EXISTS deep_clean_pending boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.deep_clean_bonus_cents(_size smallint)
 RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$ SELECT CASE _size WHEN 1 THEN 6000 WHEN 2 THEN 7200 WHEN 3 THEN 8800 WHEN 4 THEN 11600 WHEN 5 THEN 15600 ELSE 0 END $$;

-- A visit is shared by two Pros: every Estate Plus visit, and an Estate quarterly deep clean, on a paired team.
CREATE OR REPLACE FUNCTION public.cleaning_visit_paired(_size smallint, _kind text, _team_kind text)
 RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$ SELECT coalesce(_team_kind = 'paired_pros' AND (_size = 5 OR (_size = 4 AND _kind = 'quarterly_deep_clean')), false) $$;

CREATE OR REPLACE FUNCTION public.sched_booked(_pro uuid, _d date, _excl uuid)
 RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ SELECT coalesce(sum(CASE WHEN public.cleaning_visit_paired(v.size_tier, v.visit_kind, t.kind) THEN coalesce(v.budget_hours,0)/2 ELSE coalesce(v.budget_hours,0) END),0) FROM public.visits v LEFT JOIN public.cleaning_teams t ON t.id=v.cleaning_team_id WHERE (v.assigned_pro_id=_pro OR t.partner_pro_id=_pro) AND v.visit_date=_d AND v.status::text NOT IN ('canceled','skipped') AND v.id IS DISTINCT FROM _excl $function$;

CREATE OR REPLACE FUNCTION public.sched_visit_guard()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE cap numeric; hours numeric; t public.cleaning_teams; BEGIN
 IF coalesce(NEW.is_sample,false) OR NEW.status::text IN ('canceled','skipped') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NEW.visit_date IS NOT DISTINCT FROM OLD.visit_date AND NEW.assigned_pro_id IS NOT DISTINCT FROM OLD.assigned_pro_id AND NEW.budget_hours IS NOT DISTINCT FROM OLD.budget_hours AND NEW.window_key IS NOT DISTINCT FROM OLD.window_key THEN RETURN NEW; END IF;
 IF NEW.visit_date IS NOT NULL AND (TG_OP='INSERT' OR NEW.visit_date IS DISTINCT FROM OLD.visit_date) AND NEW.visit_date<public.sched_launch_date() THEN RAISE EXCEPTION 'before_launch'; END IF;
 IF NEW.booking_id IS NULL AND NEW.claim_id IS NULL THEN RETURN NEW; END IF;
 IF public.sched_dow(NEW.visit_date)=7 THEN RAISE EXCEPTION 'no_sunday'; END IF;
 IF coalesce(current_setting('tidy.capacity_override',true),'')='on' OR NEW.assigned_pro_id IS NULL THEN RETURN NEW; END IF;
 cap:=public.sched_pro_cap(NEW.assigned_pro_id,NEW.visit_date);
 hours:=coalesce(NEW.budget_hours,0);
 IF NEW.service::text='cleaning' AND NEW.size_tier>=4 THEN SELECT * INTO t FROM public.cleaning_teams WHERE id=NEW.cleaning_team_id; IF public.cleaning_visit_paired(NEW.size_tier,NEW.visit_kind,t.kind) THEN hours:=hours/2; END IF; END IF;
 IF public.sched_booked(NEW.assigned_pro_id,NEW.visit_date,NEW.id)+hours>cap+0.0001 THEN RAISE EXCEPTION 'over_capacity'; END IF;
 IF NEW.service::text='cleaning' AND EXISTS(SELECT 1 FROM public.visits v WHERE v.assigned_pro_id=NEW.assigned_pro_id AND v.visit_date=NEW.visit_date AND v.service::text='cleaning' AND v.window_key=NEW.window_key AND v.id<>NEW.id AND v.status::text NOT IN ('canceled','skipped')) THEN RAISE EXCEPTION 'window_taken'; END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.cleaning_estate_capacity_guard()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
DECLARE t public.cleaning_teams; p uuid; other public.visits; hours numeric; paired boolean;
BEGIN
 IF NEW.service::text<>'cleaning' OR NEW.assigned_pro_id IS NULL OR NEW.status::text IN ('canceled','skipped','blocked','complete') THEN RETURN NEW; END IF;
 SELECT * INTO t FROM public.cleaning_teams WHERE id=NEW.cleaning_team_id;
 paired:=public.cleaning_visit_paired(NEW.size_tier,NEW.visit_kind,t.kind);
 hours:=coalesce(NEW.budget_hours,0);
 IF paired THEN hours:=hours/2; END IF;
 FOR p IN SELECT NEW.assigned_pro_id UNION SELECT t.partner_pro_id WHERE t.partner_pro_id IS NOT NULL LOOP
 PERFORM pg_advisory_xact_lock(hashtext(p::text||NEW.visit_date::text));
 IF (NEW.size_tier=5 OR paired) AND public.sched_booked(p,NEW.visit_date,NEW.id)+hours>public.sched_pro_cap(p,NEW.visit_date)+0.0001 THEN RAISE EXCEPTION 'team_over_capacity'; END IF;
 FOR other IN SELECT v.* FROM public.visits v LEFT JOIN public.cleaning_teams ct ON ct.id=v.cleaning_team_id WHERE (v.assigned_pro_id=p OR ct.partner_pro_id=p) AND v.visit_date=NEW.visit_date AND v.service::text='cleaning' AND v.id<>NEW.id AND v.status::text NOT IN ('canceled','skipped','blocked') LOOP
 IF (NEW.size_tier>=4 AND (other.window_key IS DISTINCT FROM 'afternoon' OR other.size_tier>2)) OR (other.size_tier>=4 AND (NEW.window_key IS DISTINCT FROM 'afternoon' OR NEW.size_tier>2)) THEN RAISE EXCEPTION 'estate_requires_both_windows'; END IF;
 END LOOP;
 END LOOP;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.cleaning_visit_staff_guard()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$ DECLARE tid uuid; lead uuid; tk text; per_pro numeric; BEGIN
 IF NEW.service::text<>'cleaning' OR NEW.size_tier NOT IN (4,5) OR NEW.status::text IN ('canceled','skipped','complete','blocked') THEN RETURN NEW; END IF;
 IF NEW.size_tier=5 OR NEW.visit_kind='quarterly_deep_clean' THEN
 SELECT cleaning_team_id INTO tid FROM public.subscriptions WHERE id=NEW.subscription_id;
 NEW.cleaning_team_id:=coalesce(NEW.cleaning_team_id,tid);
 IF TG_NAME='trg_visits_zb_cleaning_team' THEN
 IF NEW.size_tier=5 THEN
 IF NOT public.cleaning_team_valid(NEW.cleaning_team_id) THEN RAISE EXCEPTION 'estate_plus_needs_verified_team'; END IF;
 SELECT lead_pro_id INTO lead FROM public.cleaning_teams WHERE id=NEW.cleaning_team_id;
 IF NEW.assigned_pro_id IS NOT NULL AND NEW.assigned_pro_id IS DISTINCT FROM lead THEN RAISE EXCEPTION 'estate_plus_lead_required'; END IF;
 NEW.assigned_pro_id:=lead;
 ELSIF NEW.cleaning_team_id IS NOT NULL AND public.cleaning_team_valid(NEW.cleaning_team_id) THEN
 -- Estate deep clean: 9 labor-hours, done by the subscription's verified two-Pro team when it has one
 SELECT lead_pro_id INTO lead FROM public.cleaning_teams WHERE id=NEW.cleaning_team_id;
 NEW.assigned_pro_id:=coalesce(lead,NEW.assigned_pro_id);
 ELSE
 NEW.cleaning_team_id:=NULL;
 END IF;
 END IF;
 END IF;
 IF TG_NAME='trg_visits_zb_cleaning_team' THEN
 NEW.time_window:='8–10 AM + 11 AM–1 PM';
 NEW.window_key:='morning';
 IF NEW.visit_date IS NOT NULL THEN
 NEW.scheduled_start:=(NEW.visit_date::timestamp+interval '8 hours') AT TIME ZONE 'America/New_York';
 NEW.scheduled_end:=(NEW.visit_date::timestamp+interval '13 hours') AT TIME ZONE 'America/New_York';
 IF NEW.visit_kind='quarterly_deep_clean' THEN
 SELECT kind INTO tk FROM public.cleaning_teams WHERE id=NEW.cleaning_team_id;
 per_pro:=coalesce(NEW.budget_hours,0)/CASE WHEN public.cleaning_visit_paired(NEW.size_tier,NEW.visit_kind,tk) THEN 2 ELSE 1 END;
 NEW.scheduled_end:=greatest(NEW.scheduled_end,(NEW.visit_date::timestamp+interval '8 hours'+make_interval(mins=>ceil((per_pro+0.5)*60)::int)) AT TIME ZONE 'America/New_York');
 END IF;
 END IF;
 END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.cleaning_pay_snapshot()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE extra integer; base integer;
BEGIN
 IF NEW.service::text<>'cleaning' OR NEW.size_tier IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
   IF OLD.completed_at IS NOT NULL OR OLD.status::text IN ('complete','blocked') THEN RETURN NEW; END IF;
   NEW.cleaning_first_visit:=OLD.cleaning_first_visit;
 END IF;
 IF TG_OP='INSERT' AND NEW.size_tier>=4 THEN
   PERFORM pg_advisory_xact_lock(hashtext(coalesce(NEW.user_id::text,NEW.subscription_id::text)));
   SELECT NOT EXISTS(SELECT 1 FROM public.visits WHERE user_id=NEW.user_id AND service::text='cleaning' AND NOT coalesce(is_redo,false) AND id<>NEW.id AND status::text NOT IN ('canceled','skipped') AND visit_date<=NEW.visit_date) INTO NEW.cleaning_first_visit;
   NEW.cleaning_first_visit:=NEW.cleaning_first_visit AND NOT coalesce(NEW.is_redo,false);
 END IF;
 base:=public.contractor_visit_pay_cents('cleaning',NEW.size_tier,'monthly',NULL,false,NULL);
 NEW.cleaning_base_pay_cents:=coalesce(NEW.cleaning_base_pay_cents,base);
 base:=NEW.cleaning_base_pay_cents;
 IF NEW.cleaning_first_visit THEN base:=base*3/2; END IF;
 IF coalesce(NEW.is_redo,false) OR NEW.status::text='blocked' THEN base:=NEW.cleaning_base_pay_cents/2;
 ELSIF NEW.visit_kind='quarterly_deep_clean' THEN base:=base+public.deep_clean_bonus_cents(NEW.size_tier); END IF;
 SELECT coalesce(sum(contractor_pay_cents),0)::integer INTO extra FROM public.addon_attaches WHERE visit_id=NEW.id AND status IN ('pending_visit','completed');
 NEW.contractor_pay_cents:=base+CASE WHEN NEW.status::text='blocked' OR coalesce(NEW.is_redo,false) THEN 0 ELSE extra END;
 NEW.visit_pay_cents:=public.pro_tier_uplift_cents(NEW.contractor_pay_cents,NEW.assigned_pro_id);
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.cleaning_pro_visit_pay(_visit uuid, _pro uuid)
 RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE v public.visits; t public.cleaning_teams; amount integer; addon integer; share integer; second uuid;
BEGIN
  IF NOT public.is_service_caller() AND auth.uid() IS DISTINCT FROM _pro AND NOT public.current_user_admin() THEN RAISE EXCEPTION 'forbidden'; END IF;
  IF NOT public.pro_on_cleaning_team_visit(_visit, _pro) THEN RAISE EXCEPTION 'visit_not_assigned'; END IF;
  SELECT * INTO v FROM public.visits WHERE id = _visit;
  IF v.service::text <> 'cleaning' THEN RETURN v.visit_pay_cents; END IF; IF coalesce(v.is_redo,false) AND v.completed_at IS NOT NULL THEN RETURN coalesce((SELECT amount_cents FROM public.redo_pay_decisions WHERE visit_id=v.id AND pro_id=_pro),0); END IF;
  IF EXISTS(SELECT 1 FROM public.cleaning_pay_lines WHERE visit_id = _visit AND pro_id = _pro) THEN SELECT sum(amount_cents)::integer INTO amount FROM public.cleaning_pay_lines WHERE visit_id = _visit AND pro_id = _pro; RETURN amount; END IF;
  SELECT * INTO t FROM public.cleaning_teams WHERE id = v.cleaning_team_id;
  share := CASE WHEN public.cleaning_visit_paired(v.size_tier, v.visit_kind, t.kind) THEN 2 ELSE 1 END;
  second := CASE WHEN share = 2 THEN coalesce(v.backup_pro_id, t.partner_pro_id) ELSE NULL END;
  amount := coalesce(v.cleaning_base_pay_cents, public.contractor_visit_pay_cents('cleaning', v.size_tier, 'monthly', NULL, false, NULL));
  IF v.cleaning_first_visit THEN amount := amount*3/2; END IF;
  IF coalesce(v.is_redo, false) OR v.status::text = 'blocked' THEN amount := coalesce(v.cleaning_base_pay_cents, public.contractor_visit_pay_cents('cleaning', v.size_tier, 'monthly', NULL, false, NULL))/2;
  ELSIF v.visit_kind = 'quarterly_deep_clean' THEN amount := amount + public.deep_clean_bonus_cents(v.size_tier); END IF;
  amount := coalesce(public.pro_tier_uplift_cents(amount, _pro), amount)/share;
  IF NOT coalesce(v.is_redo, false) AND v.status::text <> 'blocked' THEN
    SELECT coalesce(sum(CASE
      WHEN a.split_pay AND share = 2 THEN CASE WHEN _pro = v.assigned_pro_id THEN a.contractor_pay_cents - a.contractor_pay_cents/2 ELSE a.contractor_pay_cents/2 END
      WHEN a.completed_by IS NOT NULL AND a.completed_by IS DISTINCT FROM _pro THEN 0
      WHEN a.completed_by IS NULL AND _pro IS DISTINCT FROM v.assigned_pro_id THEN 0
      ELSE a.contractor_pay_cents END), 0)::integer INTO addon
    FROM public.addon_attaches a WHERE a.visit_id = v.id AND a.status IN ('pending_visit','completed');
    amount := amount + addon;
  END IF;
  RETURN amount;
END $function$;

CREATE OR REPLACE FUNCTION public.sched_place_visit(_b uuid, _anchor date, _kind text, _pay integer, _force_move boolean)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE b public.customer_bookings; c public.pro_day_claims; sub public.subscriptions; target date; win text; moved date; s record; ln jsonb; sz smallint; budget numeric;
BEGIN
  SELECT * INTO b FROM public.customer_bookings WHERE id = _b;
  SELECT * INTO c FROM public.pro_day_claims WHERE id = b.claim_id;
  SELECT * INTO sub FROM public.subscriptions WHERE id = b.subscription_id;
  -- A regular cleaning and its deep-clean upgrade share one slot: never place both for the same anchor.
  IF EXISTS (SELECT 1 FROM public.visits WHERE booking_id = _b AND anchor_date = _anchor
             AND (coalesce(visit_kind,'') = _kind OR (_kind IN ('standard','quarterly_deep_clean') AND visit_kind IN ('standard','quarterly_deep_clean')))) THEN RETURN false; END IF;
  SELECT x INTO ln FROM jsonb_array_elements(sub.plan_lines) x WHERE x->>'service' = b.service::text LIMIT 1;
  sz := NULLIF(ln->>'size_tier','')::smallint;
  budget := public.sched_budget(b.service, sz, _kind);
  target := _anchor; win := b.window_key; moved := NULL;
  IF _force_move OR public.sched_blocked(b.service, b.zip, _anchor)
     OR EXISTS (SELECT 1 FROM public.pro_date_exceptions WHERE pro_user_id = c.pro_user_id AND off_date = _anchor) THEN
    SELECT * INTO s FROM public.sched_find_slot(c.pro_user_id, b.service, b.zip, _anchor, b.window_key, budget, NULL, b.subscription_id);
    IF s.slot_date IS NULL THEN
      INSERT INTO public.reschedule_items (booking_id, claim_id, kind, reason, details, dedupe_key)
      VALUES (_b, b.claim_id, 'unplaceable', 'No room to place this visit', jsonb_build_object('date', _anchor, 'kind', _kind, 'service', b.service, 'zip', b.zip),
              'gen-' || _b || '-' || _anchor || '-' || _kind) ON CONFLICT (dedupe_key) DO NOTHING;
      RETURN false;
    END IF;
    target := s.slot_date; win := s.slot_window;
    IF NOT _force_move THEN moved := _anchor; END IF;
  END IF;
  BEGIN
    INSERT INTO public.visits (user_id, subscription_id, service, service_type, visit_date, status, size_tier, cadence, surcharge_applied,
      contractor_pay_cents, visit_kind, booking_id, claim_id, window_key, budget_hours, anchor_date, moved_from_date)
    VALUES (b.user_id, b.subscription_id, b.service, b.service::text, target, 'scheduled', sz, coalesce(ln->>'cadence', b.cadence),
      coalesce((ln->>'surcharge_applied')::boolean, false), _pay, _kind, _b, b.claim_id, win, budget, _anchor, moved)
    ON CONFLICT DO NOTHING;
    RETURN FOUND;
  EXCEPTION WHEN others THEN
    INSERT INTO public.reschedule_items (booking_id, claim_id, kind, reason, details, dedupe_key)
    VALUES (_b, b.claim_id, 'unplaceable', SQLERRM, jsonb_build_object('date', target, 'kind', _kind, 'service', b.service, 'zip', b.zip),
            'gen-' || _b || '-' || _anchor || '-' || _kind) ON CONFLICT (dedupe_key) DO NOTHING;
    RETURN false;
  END;
END $function$;

CREATE OR REPLACE FUNCTION public.sched_generate_booking(_b uuid, _until date)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE b public.customer_bookings; sub public.subscriptions; ln jsonb; sz smallint; cad text; surch boolean; kind text; pay int; xpay int;
        d date; idx int := 0; made int := 0; stop date; today date := public.sched_today(); deep boolean;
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
  xpay := public.contractor_visit_pay_cents('cleaning', sz, 'monthly', NULL, surch, NULL) + public.deep_clean_bonus_cents(sz);
  FOR d IN SELECT public.sched_dates(b.service, b.cadence, b.first_visit_date, stop, 1000) LOOP
    IF d >= today AND d >= public.sched_launch_date(b.service) THEN
      deep := b.service::text = 'cleaning' AND b.cadence = 'weekly' AND idx % 13 = 12;
      IF b.service::text = 'cleaning' AND b.cadence = 'weekly' AND NOT deep AND b.deep_clean_pending THEN
        -- A skipped or missed quarterly upgrade waits for the next eligible cleaning.
        IF public.sched_place_visit(_b, d, 'quarterly_deep_clean', xpay, false) THEN
          made := made + 1; b.deep_clean_pending := false;
          UPDATE public.customer_bookings SET deep_clean_pending = false WHERE id = _b;
        ELSIF public.sched_place_visit(_b, d, kind, pay, false) THEN made := made + 1; END IF;
      ELSIF deep THEN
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

-- When a quarterly deep clean is skipped, canceled or blocked, the upgrade moves to the member's next scheduled
-- cleaning (no extra appointment, no extra charge). If none is scheduled yet, the booking holds it as pending.
CREATE OR REPLACE FUNCTION public.deep_clean_carry_over()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE b public.customer_bookings; nv record; done boolean := false;
BEGIN
  IF NEW.visit_kind IS DISTINCT FROM 'quarterly_deep_clean' OR NEW.service::text <> 'cleaning' OR NEW.booking_id IS NULL
     OR coalesce(NEW.is_redo,false) OR NEW.status::text NOT IN ('skipped','canceled','blocked')
     OR OLD.status::text IN ('skipped','canceled','blocked','complete')
     OR coalesce(NEW.lifecycle_reason,'') IN ('day_changed','day_lost') THEN RETURN NULL; END IF;
  SELECT * INTO b FROM public.customer_bookings WHERE id = NEW.booking_id AND status = 'active';
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.id = b.subscription_id AND s.status::text = 'active') THEN RETURN NULL; END IF;
  FOR nv IN SELECT id FROM public.visits WHERE booking_id = NEW.booking_id AND status::text = 'scheduled' AND visit_kind = 'standard'
            AND NOT coalesce(is_redo,false) AND visit_date > NEW.visit_date AND visit_date >= public.sched_today() ORDER BY visit_date LIMIT 4 LOOP
    BEGIN
      UPDATE public.visits SET visit_kind = 'quarterly_deep_clean', budget_hours = public.sched_budget(service, size_tier, 'quarterly_deep_clean'),
        contractor_pay_cents = contractor_pay_cents, lifecycle_reason = 'deep_clean_carried_from_' || NEW.visit_date
      WHERE id = nv.id;
      done := true; EXIT;
    EXCEPTION WHEN others THEN NULL;  -- no room that day: try the next cleaning
    END;
  END LOOP;
  IF NOT done THEN
    UPDATE public.customer_bookings SET deep_clean_pending = true WHERE id = NEW.booking_id;
    IF EXISTS (SELECT 1 FROM public.visits WHERE booking_id = NEW.booking_id AND status::text = 'scheduled' AND visit_date > NEW.visit_date) THEN
      INSERT INTO public.reschedule_items (booking_id, claim_id, kind, reason, details, dedupe_key)
      VALUES (NEW.booking_id, b.claim_id, 'unplaceable', 'Quarterly deep clean is pending: no room on the next cleanings',
              jsonb_build_object('from_visit', NEW.id, 'date', NEW.visit_date, 'kind', 'quarterly_deep_clean'),
              'deepcarry-' || NEW.id) ON CONFLICT (dedupe_key) DO NOTHING;
    END IF;
  END IF;
  RETURN NULL;
END $function$;

DROP TRIGGER IF EXISTS zzzzzzz_deep_clean_carry_over ON public.visits;
CREATE TRIGGER zzzzzzz_deep_clean_carry_over AFTER UPDATE OF status ON public.visits
  FOR EACH ROW EXECUTE FUNCTION public.deep_clean_carry_over();
