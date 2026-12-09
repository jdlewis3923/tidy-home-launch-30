ALTER TABLE public.founding_events DROP CONSTRAINT founding_events_event_check;
ALTER TABLE public.founding_events ADD CONSTRAINT founding_events_event_check CHECK (event = ANY (ARRAY['page_view','step','tap_to_call','reserved','out_of_area','price_fallback','step_leave','click','field_focus','field_blur','price_fetch','js_error','submit_attempt','submit_failed','page_leave','partial_saved','text_my_price_open','text_my_price_failed','text_my_price_saved','price_text_prompt_shown','price_text_prompt_dismissed','price_text_prompt_submitted','recovery_queued','recovery_sent','recovery_canceled','step_jump','faq_open','faq_question','address_estimate','car_waitlist_joined','service_selected','bundle_nudge_click','step_time','referral_share_click','referral_signup','referral_nudge_sent','price_cta_click','reserve_field_blur','reserve_submit_error','hold_price_shown','hold_price_saved','call_tap','text_tap','after_hours_swap_shown']));

-- Texting window used by recovery and missed-call texts: Monday to Saturday, _open:00 to 18:00 Eastern; anything else waits for the next allowed morning.
CREATE OR REPLACE FUNCTION public.tidy_sms_window(_ts timestamptz, _open integer DEFAULT 8)
RETURNS timestamptz LANGUAGE plpgsql STABLE SET search_path TO 'public', 'pg_temp' AS $$
DECLARE loc timestamp := _ts AT TIME ZONE 'America/New_York'; d timestamp := date_trunc('day', _ts AT TIME ZONE 'America/New_York'); cand timestamp;
BEGIN
  IF extract(dow FROM loc) <> 0 AND extract(hour FROM loc) >= _open AND extract(hour FROM loc) < 18 THEN RETURN _ts; END IF;
  IF extract(hour FROM loc) < _open THEN cand := d + make_interval(hours => _open); ELSE cand := d + interval '1 day' + make_interval(hours => _open); END IF;
  WHILE extract(dow FROM cand) = 0 LOOP cand := cand + interval '1 day'; END LOOP;
  RETURN cand AT TIME ZONE 'America/New_York';
END $$;

-- A lead is saved as soon as a valid mobile or email exists; the name can arrive later.
CREATE OR REPLACE FUNCTION public.founding_save_partial(_session text, _first text, _last text, _email text, _phone text, _zip text, _services text[], _step text, _src text, _lang text, _email_consent boolean, _sms_consent boolean)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE em text := nullif(lower(trim(left(_email, 254))), ''); ph text := nullif(regexp_replace(coalesce(_phone,''), '\D', '', 'g'), ''); lid uuid;
  fn text := coalesce(left(trim(coalesce(_first, '')), 80), '');
BEGIN
  IF _session IS NULL OR char_length(_session) NOT BETWEEN 8 AND 64 THEN RETURN false; END IF;
  IF em IS NOT NULL AND em !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' THEN em := NULL; END IF;
  IF ph IS NOT NULL AND length(ph) NOT BETWEEN 10 AND 11 THEN ph := NULL; END IF;
  IF em IS NULL AND ph IS NULL THEN RETURN false; END IF;
  INSERT INTO public.founding_partial_leads AS p (session_id, first_name, last_name, email, phone, zip, services, last_step, src, lang, email_consent, sms_consent, is_test)
  VALUES (_session, fn, left(nullif(trim(_last), ''), 80), em, ph,
    CASE WHEN _zip ~ '^\d{5}$' THEN _zip END, coalesce(_services[1:3], '{}'), left(_step, 40), left(_src, 60),
    CASE WHEN _lang IN ('en','es') THEN _lang END, coalesce(_email_consent, false), coalesce(_sms_consent, false),
    lower(_session) ~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)' OR coalesce(em, '') LIKE 'agent-test+%@example.com'
      OR (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin')))
  ON CONFLICT (session_id) DO UPDATE SET first_name = CASE WHEN EXCLUDED.first_name <> '' THEN EXCLUDED.first_name ELSE p.first_name END, last_name = coalesce(EXCLUDED.last_name, p.last_name),
    email = coalesce(EXCLUDED.email, p.email), phone = coalesce(EXCLUDED.phone, p.phone), zip = coalesce(EXCLUDED.zip, p.zip),
    services = EXCLUDED.services, last_step = EXCLUDED.last_step, email_consent = EXCLUDED.email_consent, sms_consent = EXCLUDED.sms_consent,
    is_test = p.is_test OR EXCLUDED.is_test, updated_at = now()
  WHERE p.converted_reservation_id IS NULL
  RETURNING id INTO lid;
  IF lid IS NOT NULL THEN PERFORM public.founding_recovery_schedule(lid); END IF;
  RETURN true;
END $function$;

-- Reserve-form autosave: one full-name field (split on the last space) and the plan total.
CREATE OR REPLACE FUNCTION public.founding_autosave(_session text, _name text, _email text, _phone text, _zip text, _services text[], _step text, _src text, _lang text, _email_consent boolean, _sms_consent boolean, _price_cents integer)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE nm text := regexp_replace(trim(coalesce(_name, '')), '\s+', ' ', 'g'); f text; l text; ok boolean;
BEGIN
  IF position(' ' IN nm) > 0 THEN f := regexp_replace(nm, '\s\S+$', ''); l := regexp_replace(nm, '^.*\s', ''); ELSE f := nm; END IF;
  ok := public.founding_save_partial(_session, f, l, _email, _phone, _zip, _services, _step, _src, _lang, _email_consent, _sms_consent);
  IF ok AND _price_cents BETWEEN 100 AND 200000 THEN
    UPDATE public.founding_partial_leads SET price_cents = _price_cents WHERE session_id = _session AND converted_reservation_id IS NULL;
  END IF;
  RETURN ok;
END $function$;
REVOKE ALL ON FUNCTION public.founding_autosave(text, text, text, text, text, text[], text, text, text, boolean, boolean, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.founding_autosave(text, text, text, text, text, text[], text, text, text, boolean, boolean, integer) TO anon, authenticated, service_role;

-- Recovery follow-ups: +1 hour and +24 hours (was +2h / +48h).
ALTER TABLE public.founding_recovery_sends DROP CONSTRAINT founding_recovery_sends_kind_check;
ALTER TABLE public.founding_recovery_sends ADD CONSTRAINT founding_recovery_sends_kind_check CHECK (kind = ANY (ARRAY['2h','48h','1h','24h']));

CREATE OR REPLACE FUNCTION public.founding_recovery_sms_body(_kind text, _lang text, _zip text, _services text[])
 RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE
    WHEN _kind IN ('2h','1h') AND _lang = 'es' THEN 'Tidy: Tu precio fundador en ' || public.founding_hood(_zip) || ' está guardado: ' || public.founding_recovery_link(_kind, _zip, _lang, _services) || ' Responde STOP para salir'
    WHEN _kind IN ('2h','1h') THEN 'Tidy: Your ' || public.founding_hood(_zip) || ' founding price is saved: ' || public.founding_recovery_link(_kind, _zip, _lang, _services) || ' Reply STOP to opt out'
    WHEN _lang = 'es' THEN 'Tidy: Los cupos fundadores en ' || public.founding_hood(_zip) || ' son solo 25. Tu precio: ' || public.founding_recovery_link(_kind, _zip, _lang, _services) || ' Responde STOP para salir'
    ELSE 'Tidy: Founding spots in ' || public.founding_hood(_zip) || ' are limited to 25. Your price: ' || public.founding_recovery_link(_kind, _zip, _lang, _services) || ' Reply STOP to opt out' END $function$;

CREATE OR REPLACE FUNCTION public.founding_recovery_schedule(_lead uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE l public.founding_partial_leads; ch text; e164 text; k text; due timestamptz; lg text; st text;
BEGIN
  SELECT * INTO l FROM public.founding_partial_leads WHERE id = _lead;
  IF l.id IS NULL OR l.converted_reservation_id IS NOT NULL OR public.founding_hood(l.zip) IS NULL THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.founding_recovery_sends WHERE lead_id = l.id) THEN RETURN; END IF;
  -- "Hold my price" already sends its own price text and +24h follow-up; never stack a second sequence.
  IF EXISTS (SELECT 1 FROM public.sms_outbox WHERE idempotency_key = 'price-text:' || l.id) THEN RETURN; END IF;
  IF l.sms_consent AND l.phone IS NOT NULL THEN ch := 'sms'; ELSIF l.email_consent AND l.email IS NOT NULL THEN ch := 'email'; ELSE RETURN; END IF;
  lg := coalesce(l.lang, 'en'); st := CASE WHEN l.is_test THEN 'dry_run' ELSE 'queued' END;
  e164 := CASE WHEN l.phone IS NULL THEN NULL ELSE '+' || CASE WHEN length(l.phone) = 10 THEN '1' || l.phone ELSE l.phone END END;
  FOREACH k IN ARRAY ARRAY['1h','24h'] LOOP
    due := public.tidy_sms_window(now() + CASE WHEN k = '1h' THEN interval '1 hour' ELSE interval '24 hours' END, 9);
    IF ch = 'sms' THEN
      INSERT INTO public.sms_outbox (to_phone_e164, body, idempotency_key, template_name, triggered_by, status, queued_reason, release_after, expires_at)
      VALUES (e164, public.founding_recovery_sms_body(k, lg, l.zip, l.services), 'recover-' || k || ':' || l.id, 'founding_recovery_' || k, 'founding_recovery', st, 'founding_recovery', due, due + interval '1 day')
      ON CONFLICT (idempotency_key) DO NOTHING;
    END IF;
    INSERT INTO public.founding_recovery_sends (lead_id, kind, channel, due_at, status, sms_key, detail)
    VALUES (l.id, k, ch, due, st, CASE WHEN ch = 'sms' THEN 'recover-' || k || ':' || l.id END, jsonb_build_object('zip', l.zip, 'lang', lg))
    ON CONFLICT (lead_id, kind) DO NOTHING;
  END LOOP;
  IF NOT l.is_test THEN
    INSERT INTO public.founding_events (session_id, event, src, zip, lang, detail) VALUES (l.session_id, 'recovery_queued', l.src, l.zip, lg, jsonb_build_object('channel', ch));
  END IF;
EXCEPTION WHEN OTHERS THEN RETURN;
END $function$;

-- "Hold my price for 7 days": mobile only (no name needed); one price text now and one follow-up at +24h.
CREATE OR REPLACE FUNCTION public.founding_text_my_price(_session text, _first text, _phone text, _zip text, _services text[], _step text, _src text, _lang text, _price_cents integer)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE l public.founding_partial_leads; e164 text; lg text; st text;
BEGIN
  IF _price_cents IS NULL OR _price_cents NOT BETWEEN 100 AND 200000 THEN RETURN false; END IF;
  IF NOT public.founding_save_partial(_session, _first, NULL, NULL, _phone, _zip, _services, _step, _src, _lang, false, true) THEN RETURN false; END IF;
  UPDATE public.founding_partial_leads SET price_cents = _price_cents WHERE session_id = _session RETURNING * INTO l;
  IF l.id IS NULL OR l.phone IS NULL OR NOT l.sms_consent OR l.converted_reservation_id IS NOT NULL THEN RETURN true; END IF;
  e164 := '+' || CASE WHEN length(l.phone) = 10 THEN '1' || l.phone ELSE l.phone END;
  -- One price text per phone per day (abuse guard).
  IF EXISTS (SELECT 1 FROM public.sms_outbox WHERE to_phone_e164 = e164 AND template_name = 'founding_price_text' AND created_at > now() - interval '24 hours') THEN RETURN true; END IF;
  lg := coalesce(l.lang, 'en');
  st := CASE WHEN l.is_test THEN 'dry_run' ELSE 'queued' END;
  INSERT INTO public.sms_outbox (to_phone_e164, body, idempotency_key, template_name, triggered_by, status, queued_reason, release_after, expires_at)
  VALUES
    (e164, public.founding_price_text_body('first', lg, l.first_name, _price_cents), 'price-text:' || l.id, 'founding_price_text', 'founding_text_my_price', st, 'price_text', public.tidy_price_text_window(now()), now() + interval '2 days'),
    (e164, public.founding_price_text_body('followup', lg, l.first_name, _price_cents), 'price-text-24h:' || l.id, 'founding_price_text_followup', 'founding_text_my_price', st, 'price_text_followup', public.tidy_sms_window(now() + interval '24 hours', 9), now() + interval '3 days')
  ON CONFLICT (idempotency_key) DO NOTHING;
  UPDATE public.founding_partial_leads SET followed_up_at = coalesce(followed_up_at, now()) WHERE id = l.id;
  RETURN true;
END $function$;

-- Missed call to the Tidy line: one text back per number per 24 hours. Applicants, Pros and people who already reserved are skipped.
CREATE OR REPLACE FUNCTION public.missed_call_textback(_from text, _call_sid text, _reason text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE d text := regexp_replace(coalesce(_from, ''), '\D', '', 'g'); e164 text; why text; rel timestamptz; st text := 'queued';
BEGIN
  IF length(d) = 10 THEN d := '1' || d; END IF;
  IF length(d) <> 11 OR left(d, 1) <> '1' THEN why := 'not_a_us_number';
  ELSE
    e164 := '+' || d;
    IF public.is_candidate_phone(e164) THEN why := 'applicant_or_pro';
    ELSIF EXISTS (SELECT 1 FROM public.sms_outbox WHERE to_phone_e164 = e164 AND template_name = 'missed_call_textback' AND created_at > now() - interval '24 hours') THEN why := 'texted_in_last_24h';
    ELSIF EXISTS (SELECT 1 FROM public.reservations r WHERE right(regexp_replace(coalesce(r.phone, ''), '\D', '', 'g'), 10) = right(d, 10)) THEN why := 'already_reserved';
    END IF;
  END IF;
  IF why IS NULL THEN
    IF _call_sid = 'CA00000000000000000000000000000000' THEN st := 'dry_run'; END IF;
    rel := public.tidy_sms_window(now(), 8);
    INSERT INTO public.sms_outbox (to_phone_e164, body, idempotency_key, template_name, triggered_by, status, queued_reason, release_after, expires_at)
    VALUES (e164, 'Tidy: Sorry we missed your call. Reply here with any question, or finish your reservation in 60 seconds: jointidy.co/founding?src=missed-call Reply STOP to opt out',
      'missed-call:' || e164 || ':' || to_char(now() AT TIME ZONE 'America/New_York', 'YYYYMMDD'), 'missed_call_textback', 'twilio-voice', st, 'missed_call', rel, rel + interval '1 day')
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
  INSERT INTO public.integration_logs (source, event, status, detail)
  VALUES ('twilio', 'missed_call_textback', 'success', jsonb_build_object('queued', why IS NULL, 'skipped', why, 'reason', left(coalesce(_reason, ''), 40), 'call_sid', left(coalesce(_call_sid, ''), 40), 'last4', right(d, 4)));
  RETURN jsonb_build_object('queued', why IS NULL, 'skipped', why);
END $function$;
REVOKE ALL ON FUNCTION public.missed_call_textback(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.missed_call_textback(text, text, text) TO service_role;

-- Admin: funnel by source for today (Eastern) and the last 7 days; tests and bots excluded.
CREATE OR REPLACE FUNCTION public.admin_founding_funnel()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE day_start timestamptz := date_trunc('day', now() AT TIME ZONE 'America/New_York') AT TIME ZONE 'America/New_York'; result jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  WITH ev AS (
    SELECT e.* FROM public.founding_events e
    WHERE e.created_at >= now() - interval '7 days' AND NOT e.is_test AND NOT e.is_bot
      AND lower(e.session_id) !~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)'
      AND NOT EXISTS (SELECT 1 FROM public.reservations r WHERE r.is_test_row AND (r.session_id = e.session_id OR r.id = e.reservation_id))
  ), sess AS (
    SELECT session_id, min(created_at) AS started_at,
      (array_agg(src ORDER BY created_at) FILTER (WHERE src IS NOT NULL AND src <> ''))[1] AS src,
      bool_or(event = 'reserved') AS reserved,
      bool_or(event = 'step' AND step IN ('services','sizes','price','reserve')) AS s_services,
      bool_or(event = 'step' AND step IN ('sizes','price','reserve')) AS s_sizes,
      bool_or(event = 'step' AND step IN ('price','reserve')) AS s_price,
      bool_or(event = 'step' AND step = 'reserve') AS s_reserve
    FROM ev GROUP BY session_id
  ), tagged AS (
    SELECT *, CASE WHEN src ~* '^hanger' THEN 'hanger' WHEN src ~* '^(meta|fb|ig|facebook|instagram)' THEN 'meta' WHEN src IS NULL THEN 'direct' ELSE 'other' END AS grp FROM sess
  ), rows AS (
    SELECT w.win, g.grp,
      count(*) FILTER (WHERE t.session_id IS NOT NULL) AS zip,
      count(*) FILTER (WHERE t.s_services OR t.reserved) AS services,
      count(*) FILTER (WHERE t.s_sizes OR t.reserved) AS sizes,
      count(*) FILTER (WHERE t.s_price OR t.reserved) AS price,
      count(*) FILTER (WHERE t.s_reserve OR t.reserved) AS reserve,
      count(*) FILTER (WHERE t.reserved) AS reserved
    FROM (VALUES ('today'), ('week')) w(win)
    CROSS JOIN (VALUES ('hanger', 1), ('meta', 2), ('direct', 3), ('other', 4)) g(grp, ord)
    LEFT JOIN tagged t ON t.grp = g.grp AND (w.win = 'week' OR t.started_at >= day_start)
    GROUP BY w.win, g.grp, g.ord ORDER BY w.win, g.ord
  )
  SELECT jsonb_build_object(
    'today', coalesce((SELECT jsonb_agg(to_jsonb(r) - 'win') FROM rows r WHERE r.win = 'today'), '[]'::jsonb),
    'week', coalesce((SELECT jsonb_agg(to_jsonb(r) - 'win') FROM rows r WHERE r.win = 'week'), '[]'::jsonb)) INTO result;
  RETURN result;
END $function$;
REVOKE ALL ON FUNCTION public.admin_founding_funnel() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_founding_funnel() TO authenticated, service_role;