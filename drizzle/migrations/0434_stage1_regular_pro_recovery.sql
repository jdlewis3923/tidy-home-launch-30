-- Stage 1 (owner-approved Dec 26 2026): a Pro call-off no longer moves the member's visit silently.
-- Recovery: identify the visit, check a date with the regular Pro and qualified alternates,
-- open a tracked Customer Care item, alert, and tell the member. Nothing moves until the member agrees.
-- One-visit substitutes (admin_set_visit_pro) change only that visit; the booking keeps the regular Pro.
ALTER TABLE public.reschedule_items DROP CONSTRAINT IF EXISTS reschedule_items_kind_check;
ALTER TABLE public.reschedule_items ADD CONSTRAINT reschedule_items_kind_check
  CHECK (kind = ANY (ARRAY['unplaceable','day_loss','inactive_pro','hours_shortened','pro_unavailable']));

CREATE OR REPLACE FUNCTION public.sched_pro_unavailable(_visit uuid, _reason text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v public.visits; s record; budget numeric; alts jsonb := '[]'::jsonb; pro_name text; es boolean; svc text; d text; dk text;
BEGIN
  SELECT * INTO v FROM public.visits WHERE id = _visit;
  IF NOT FOUND OR v.status::text <> 'scheduled' THEN RETURN 'skipped'; END IF;
  budget := coalesce(v.budget_hours, public.sched_budget(v.service, v.size_tier, v.visit_kind));
  IF v.assigned_pro_id IS NOT NULL THEN
    SELECT * INTO s FROM public.sched_find_slot(v.assigned_pro_id, v.service, v.zip, v.visit_date, v.window_key, budget, v.id, v.subscription_id);
  END IF;
  SELECT coalesce(jsonb_agg(DISTINCT jsonb_build_object('pro_user_id', pc.pro_user_id, 'first_name', public.sched_pro_first_name(pc.pro_user_id))), '[]'::jsonb)
    INTO alts
    FROM public.pro_day_claims pc
   WHERE pc.service = v.service AND pc.zip = v.zip AND pc.status = 'active'
     AND pc.pro_user_id IS DISTINCT FROM v.assigned_pro_id
     AND public.sched_pro_active(pc.pro_user_id)
     AND NOT EXISTS (SELECT 1 FROM public.pro_date_exceptions e WHERE e.pro_user_id = pc.pro_user_id AND e.off_date = v.visit_date);
  pro_name := public.sched_pro_first_name(v.assigned_pro_id);
  dk := 'unavail-' || _visit || '-' || v.visit_date;
  INSERT INTO public.reschedule_items (visit_id, booking_id, claim_id, kind, reason, details, dedupe_key)
  VALUES (_visit, v.booking_id, v.claim_id, 'pro_unavailable', _reason, jsonb_build_object(
      'date', v.visit_date, 'window', v.window_key, 'service', v.service, 'zip', v.zip,
      'regular_pro_user_id', v.assigned_pro_id, 'regular_pro_first_name', pro_name,
      'alt_date_with_regular_pro', s.slot_date, 'alt_window_with_regular_pro', s.slot_window,
      'alternate_pros', alts,
      'next_step', 'Offer the member another date with their regular Pro, or a qualified alternate once that Pro accepts. Move or reassign only after the member agrees. A one-visit substitute does not change the regular Pro.'), dk)
  ON CONFLICT (dedupe_key) DO UPDATE SET status = 'open', resolved_at = NULL, details = EXCLUDED.details;
  PERFORM public.sched_alert('schedule_pro_unavailable', 'Customer Care: a member needs options',
    format('%s is unavailable for a %s visit on %s (%s). %s; %s. Open Reschedules.', coalesce(pro_name, 'A Pro'), public.sched_svc_label(v.service), public.sched_fmt(v.visit_date), coalesce(v.zip, '—'),
      CASE WHEN s.slot_date IS NOT NULL THEN 'Same Pro is open ' || public.sched_fmt(s.slot_date) ELSE 'No open date with the same Pro' END,
      CASE WHEN jsonb_array_length(alts) > 0 THEN jsonb_array_length(alts) || ' alternate Pro(s) to check' ELSE 'no alternate Pro on file' END),
    'critical', '/admin/reschedules', dk);
  es := public.user_lang(v.user_id) = 'es';
  svc := CASE v.service::text WHEN 'cleaning' THEN CASE WHEN es THEN 'limpieza' ELSE 'cleaning' END WHEN 'lawn' THEN CASE WHEN es THEN 'grama' ELSE 'lawn' END ELSE CASE WHEN es THEN 'cuidado del carro' ELSE 'car care' END END;
  d := to_char(v.visit_date, 'FMMM/FMDD');
  PERFORM public.sched_customer_notice(v.user_id, 'pro_unavailable',
    CASE WHEN es THEN 'Tu visita necesita una actualización' ELSE 'Your visit needs a quick update' END,
    CASE WHEN es THEN format('Tu Pro habitual de Tidy no está disponible para tu visita de %s del %s. Tidy Customer Care te contactará con opciones: otra fecha con tu Pro, o otro Pro calificado una vez confirmado. Nada cambia hasta que tú elijas.', svc, d)
         ELSE format('Your regular Tidy Pro is unavailable for your %s visit on %s. Tidy Customer Care will contact you with options: another date with your Pro, or a qualified alternate once confirmed. Nothing changes until you choose.', svc, d) END,
    dk, _visit,
    CASE WHEN es THEN format('Tidy: tu Pro habitual no está disponible para tu visita de %s del %s. Tidy Customer Care te escribirá con opciones: otra fecha con tu Pro, u otro Pro calificado una vez confirmado. Nada cambia hasta que tú elijas. — Tidy Customer Care', svc, d)
         ELSE format('Tidy: your regular Pro is unavailable for your %s visit on %s. Tidy Customer Care will reach out with options: another date with your Pro, or a qualified alternate once confirmed. Nothing changes until you choose. — Tidy Customer Care', svc, d) END,
    (v.visit_date::timestamp + interval '20 hours') AT TIME ZONE 'America/New_York');
  RETURN 'queued';
END $function$;
REVOKE ALL ON FUNCTION public.sched_pro_unavailable(uuid, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.pro_mark_off(_date date, _note text DEFAULT NULL::text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE uid uuid := public.sched_me_pro(); today date := public.sched_today(); v_kind text; v record; moved int := 0; queued int := 0; r text; n60 int;
BEGIN
  IF _date < today THEN RAISE EXCEPTION 'date_passed'; END IF;
  -- Inside 14 days = call-off (counted). 14+ days out = planned time off (not counted).
  v_kind := CASE WHEN _date < today + 14 THEN 'call_off' ELSE 'time_off' END;
  INSERT INTO public.pro_date_exceptions (pro_user_id, off_date, kind, note) VALUES (uid, _date, v_kind, left(_note, 300))
  ON CONFLICT (pro_user_id, off_date) DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'already_off'; END IF;
  -- Owner rule Dec 26 2026: never move a member's visit silently. Customer Care offers options; the member chooses.
  FOR v IN SELECT id FROM public.visits WHERE assigned_pro_id = uid AND visit_date = _date AND status::text = 'scheduled' ORDER BY scheduled_start LOOP
    r := public.sched_pro_unavailable(v.id, v_kind);
    IF r = 'queued' THEN queued := queued + 1; END IF;
  END LOOP;
  IF v_kind = 'call_off' THEN
    SELECT count(*) INTO n60 FROM public.pro_date_exceptions e WHERE e.pro_user_id = uid AND e.kind = 'call_off' AND e.created_at > now() - interval '60 days';
    IF n60 > 2 THEN
      PERFORM public.sched_alert('schedule_calloffs', format('%s has called off %s times in 60 days', public.sched_pro_first_name(uid), n60),
        'More than 2 call-offs in 60 days.', 'critical', '/admin/reschedules', 'calloffs-' || uid || '-' || today);
    END IF;
  END IF;
  RETURN jsonb_build_object('ok', true, 'kind', v_kind, 'moved', moved, 'queued', queued);
END $function$;

-- The 6 PM "your visit is tomorrow" reminder skips visits with an open Customer Care item.
CREATE OR REPLACE FUNCTION public.sched_tick()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE c public.pro_day_claims; b public.customer_bookings; q record; v record; uid uuid; today date := public.sched_today();
        hr int := extract(hour FROM now() AT TIME ZONE 'America/New_York')::int; n_drop int := 0; es boolean; en_txt text; es_txt text; t record;
BEGIN
  FOR uid IN SELECT DISTINCT pro_user_id FROM public.pro_day_claims WHERE status IN ('pending','active') LOOP
    PERFORM public.sched_sync_pro(uid);
  END LOOP;
  UPDATE public.pro_day_claims SET start_time = pending_start, end_time = pending_end, pending_start = NULL, pending_end = NULL, hours_effective = NULL
   WHERE hours_effective IS NOT NULL AND hours_effective <= today AND pending_start IS NOT NULL;
  FOR c IN SELECT * FROM public.pro_day_claims WHERE status = 'dropping' AND drop_effective <= today LOOP
    FOR b IN SELECT * FROM public.customer_bookings WHERE claim_id = c.id AND status = 'active' LOOP
      UPDATE public.visits SET status = 'canceled', lifecycle_reason = 'day_lost' WHERE booking_id = b.id AND status::text = 'scheduled' AND visit_date >= c.drop_effective;
      UPDATE public.customer_bookings SET status = 'ended', ended_at = now(), end_reason = 'day_lost' WHERE id = b.id;
      INSERT INTO public.sched_waitlist (user_id, subscription_id, service, zip, kind) VALUES (b.user_id, b.subscription_id, b.service, b.zip, 'zip') ON CONFLICT DO NOTHING;
      PERFORM public.sched_customer_notice(b.user_id, 'moved_to_waitlist', 'You''re on the waitlist',
        format('Your %s day ended and no other day had room yet. You''re first in line — we''ll offer the next opening and hold it 48 hours.', public.sched_svc_label(b.service)),
        'wl-dayloss-' || b.id, NULL, NULL, NULL);
    END LOOP;
    UPDATE public.pro_day_claims SET status = 'ended', ended_at = now() WHERE id = c.id;
    n_drop := n_drop + 1;
    IF EXISTS (SELECT 1 FROM public.service_days WHERE service = c.service AND zip = c.zip AND weekday = c.weekday AND active AND close_effective IS NULL) THEN
      FOR uid IN SELECT DISTINCT a.contractor_id FROM public.applicants a WHERE a.contractor_id IS NOT NULL AND a.contractor_id <> c.pro_user_id AND c.service = ANY(public.sched_pro_services(a.contractor_id)) LOOP
        PERFORM public.sched_pro_notice(uid, 'open_day', format('%s in %s is open', public.sched_day_name(c.weekday), c.zip),
          format('%s in %s is open — claim it in your schedule.', public.sched_day_name(c.weekday), c.zip), '/pro/schedule', 'reopen-' || c.id || '-' || uid);
      END LOOP;
    END IF;
  END LOOP;
  UPDATE public.service_days SET active = false, closed_at = now() WHERE active AND close_effective IS NOT NULL AND close_effective <= today;
  FOR c IN SELECT * FROM public.pro_day_claims WHERE status = 'dropping' AND drop_effective - today IN (7, 1) LOOP
    PERFORM public.sched_pro_notice(c.pro_user_id, 'drop_reminder', format('%s in %s ends %s', public.sched_day_name(c.weekday), c.zip, public.sched_fmt(c.drop_effective)),
      format('Your last %s in %s is before %s.', public.sched_day_name(c.weekday), c.zip, public.sched_fmt(c.drop_effective)), '/pro/schedule', 'drop-rem-' || c.id || '-' || (c.drop_effective - today));
  END LOOP;
  UPDATE public.sched_first_right SET status = 'expired' WHERE status = 'offered' AND expires_at <= now();
  FOR q IN UPDATE public.sched_waitlist SET status = 'expired' WHERE status = 'offered' AND hold_until <= now() RETURNING service, zip LOOP
    PERFORM public.sched_waitlist_offer(q.service, q.zip);
  END LOOP;
  FOR q IN SELECT DISTINCT service, zip FROM public.sched_waitlist WHERE status = 'waiting' LOOP
    PERFORM public.sched_waitlist_offer(q.service, q.zip);
  END LOOP;
  IF public.sched_once('wl-holds-' || today) THEN PERFORM public.sched_waitlist_holds(); END IF;
  IF hr = 18 THEN
    FOR v IN SELECT id, user_id, service, window_key, scheduled_start FROM public.visits WHERE visit_date = today + 1 AND booking_id IS NOT NULL AND status::text = 'scheduled'
      AND NOT EXISTS (SELECT 1 FROM public.reschedule_items ri WHERE ri.visit_id = visits.id AND ri.status = 'open') LOOP
      es := public.user_lang(v.user_id) = 'es';
      SELECT * INTO t FROM public.sched_window_times(v.service, coalesce(v.window_key, (public.sched_windows(v.service))[1]));
      IF v.service::text = 'lawn' THEN
        en_txt := 'Your Tidy lawn visit is tomorrow — done by 6 PM.'; es_txt := 'Su visita de grama de Tidy es mañana — lista antes de las 6 PM.';
      ELSE
        en_txt := format('Your Tidy %s is tomorrow, arriving %s.', CASE WHEN v.service::text = 'cleaning' THEN 'cleaning' ELSE 'car care' END, t.label);
        es_txt := format('Su %s de Tidy es mañana, llegando %s.', CASE WHEN v.service::text = 'cleaning' THEN 'limpieza' ELSE 'cuidado del auto' END, t.label);
      END IF;
      BEGIN
        PERFORM public.notify_member(v.user_id, 'visit_reminder', CASE WHEN es THEN 'Su visita de Tidy es mañana' ELSE 'Your Tidy visit is tomorrow' END,
          CASE WHEN es THEN es_txt ELSE en_txt END, 'remind-' || v.id, v.id, NULL);
      EXCEPTION WHEN unique_violation THEN NULL;
      END;
      PERFORM public.sched_customer_sms(v.user_id, 'Tidy: ' || CASE WHEN es THEN es_txt ELSE en_txt END, 'remind-' || v.id, 'visit_reminder', v.scheduled_start);
    END LOOP;
  END IF;
  IF public.sched_once('ladder-' || today) THEN PERFORM public.sched_ladder(); END IF;
  RETURN jsonb_build_object('drops_processed', n_drop);
END $function$;
