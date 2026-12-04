ALTER TABLE public.founding_events DROP CONSTRAINT IF EXISTS founding_events_event_check;
ALTER TABLE public.founding_events ADD CONSTRAINT founding_events_event_check CHECK (event = ANY (ARRAY[
  'page_view','step','tap_to_call','reserved','out_of_area','price_fallback',
  'step_leave','click','field_focus','field_blur','price_fetch','js_error','submit_attempt','submit_failed','page_leave','partial_saved']));
ALTER TABLE public.founding_events ADD COLUMN IF NOT EXISTS detail jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.founding_events ADD COLUMN IF NOT EXISTS ms integer;
CREATE INDEX IF NOT EXISTS founding_events_event_created_idx ON public.founding_events (event, created_at DESC);

-- Keep visitor-supplied detail small and free of typed values.
CREATE OR REPLACE FUNCTION public.founding_event_sanitize()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE k text; clean jsonb := '{}'::jsonb;
BEGIN
  IF jsonb_typeof(NEW.detail) IS DISTINCT FROM 'object' THEN NEW.detail := '{}'::jsonb; END IF;
  FOR k IN SELECT jsonb_object_keys(NEW.detail) LOOP
    IF k = ANY (ARRAY['label','field','valid','outcome','source','reason','message','from','to','attempt','missing','count']) THEN
      clean := clean || jsonb_build_object(k, CASE WHEN jsonb_typeof(NEW.detail->k) = 'string' THEN to_jsonb(left(NEW.detail->>k, 160)) ELSE NEW.detail->k END);
    END IF;
  END LOOP;
  IF length(clean::text) > 1000 THEN clean := '{}'::jsonb; END IF;
  NEW.detail := clean;
  IF NEW.ms IS NOT NULL THEN NEW.ms := greatest(0, least(NEW.ms, 86400000)); END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.founding_event_sanitize() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS founding_event_sanitize ON public.founding_events;
CREATE TRIGGER founding_event_sanitize BEFORE INSERT ON public.founding_events FOR EACH ROW EXECUTE FUNCTION public.founding_event_sanitize();

-- Emergency owner alert for technical failures hitting a real visitor.
CREATE OR REPLACE FUNCTION public.founding_event_tech_alert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE what text;
BEGIN
  IF NEW.is_test OR NEW.event NOT IN ('js_error','price_fallback','submit_failed') THEN RETURN NEW; END IF;
  what := CASE NEW.event WHEN 'js_error' THEN 'A page error hit a real visitor on /founding'
    WHEN 'price_fallback' THEN 'Live prices failed for a real visitor on /founding (backup prices shown)'
    ELSE 'A real visitor''s reservation failed to submit on /founding' END;
  INSERT INTO public.admin_alerts (alert_type, level, category, tier, title, what, why_today, if_ignored, body, context, action_label, action_url, dedupe_key)
  VALUES ('founding_tech_failure', 'critical', 'site', 'urgent', what, what,
    'Door hangers are driving visitors to /founding right now',
    'Visitors may leave without reserving',
    coalesce(NEW.detail->>'reason', NEW.detail->>'message', ''),
    jsonb_build_object('event', NEW.event, 'session_id', NEW.session_id, 'src', NEW.src, 'zip', NEW.zip, 'step', NEW.step, 'detail', NEW.detail),
    'Open funnel', '/admin/funnel',
    'founding_tech:' || NEW.event || ':' || to_char(date_trunc('hour', NEW.created_at AT TIME ZONE 'America/New_York'), 'YYYY-MM-DD"T"HH24'))
  ON CONFLICT DO NOTHING;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.founding_event_tech_alert() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS founding_event_tech_alert ON public.founding_events;
CREATE TRIGGER founding_event_tech_alert AFTER INSERT ON public.founding_events FOR EACH ROW EXECUTE FUNCTION public.founding_event_tech_alert();

-- Partial reservations (typed contact details, not submitted).
CREATE TABLE public.founding_partial_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id text NOT NULL UNIQUE,
  first_name text, last_name text, email text, phone text, zip text,
  services text[] NOT NULL DEFAULT '{}',
  last_step text, src text, lang text,
  email_consent boolean NOT NULL DEFAULT false,
  sms_consent boolean NOT NULL DEFAULT false,
  converted_reservation_id uuid,
  is_test boolean NOT NULL DEFAULT false,
  followed_up_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.founding_partial_leads TO authenticated;
GRANT ALL ON public.founding_partial_leads TO service_role;
ALTER TABLE public.founding_partial_leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read partial leads" ON public.founding_partial_leads FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins update partial leads" ON public.founding_partial_leads FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.founding_save_partial(
  _session text, _first text, _last text, _email text, _phone text, _zip text,
  _services text[], _step text, _src text, _lang text, _email_consent boolean, _sms_consent boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE em text := nullif(lower(trim(left(_email, 254))), ''); ph text := nullif(regexp_replace(coalesce(_phone,''), '\D', '', 'g'), '');
BEGIN
  IF _session IS NULL OR char_length(_session) NOT BETWEEN 8 AND 64 THEN RETURN false; END IF;
  IF nullif(trim(_first), '') IS NULL THEN RETURN false; END IF;
  IF em IS NOT NULL AND em !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' THEN em := NULL; END IF;
  IF ph IS NOT NULL AND length(ph) NOT BETWEEN 10 AND 11 THEN ph := NULL; END IF;
  IF em IS NULL AND ph IS NULL THEN RETURN false; END IF;
  INSERT INTO public.founding_partial_leads AS p (session_id, first_name, last_name, email, phone, zip, services, last_step, src, lang, email_consent, sms_consent, is_test)
  VALUES (_session, left(trim(_first), 80), left(nullif(trim(_last), ''), 80), em, ph,
    CASE WHEN _zip ~ '^\d{5}$' THEN _zip END, coalesce(_services[1:3], '{}'), left(_step, 40), left(_src, 60),
    CASE WHEN _lang IN ('en','es') THEN _lang END, coalesce(_email_consent, false), coalesce(_sms_consent, false),
    lower(_session) ~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)' OR coalesce(em, '') LIKE 'agent-test+%@example.com'
      OR (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin')))
  ON CONFLICT (session_id) DO UPDATE SET first_name = EXCLUDED.first_name, last_name = coalesce(EXCLUDED.last_name, p.last_name),
    email = coalesce(EXCLUDED.email, p.email), phone = coalesce(EXCLUDED.phone, p.phone), zip = coalesce(EXCLUDED.zip, p.zip),
    services = EXCLUDED.services, last_step = EXCLUDED.last_step, email_consent = EXCLUDED.email_consent, sms_consent = EXCLUDED.sms_consent,
    is_test = p.is_test OR EXCLUDED.is_test, updated_at = now()
  WHERE p.converted_reservation_id IS NULL;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.founding_save_partial(text,text,text,text,text,text,text[],text,text,text,boolean,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.founding_save_partial(text,text,text,text,text,text,text[],text,text,text,boolean,boolean) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.founding_partial_mark_converted()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.founding_partial_leads SET converted_reservation_id = NEW.id, updated_at = now()
  WHERE converted_reservation_id IS NULL
    AND ((NEW.session_id IS NOT NULL AND session_id = NEW.session_id) OR (NEW.email IS NOT NULL AND email = lower(NEW.email)));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.founding_partial_mark_converted() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS founding_partial_mark_converted ON public.reservations;
CREATE TRIGGER founding_partial_mark_converted AFTER INSERT ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.founding_partial_mark_converted();

-- Admin funnel report with per-session drop-off cause.
CREATE OR REPLACE FUNCTION public.admin_founding_dropoff(_since timestamptz DEFAULT NULL, _until timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE since timestamptz := coalesce(_since, now() - interval '24 hours'); result jsonb; day_start timestamptz := date_trunc('day', now() AT TIME ZONE 'America/New_York') AT TIME ZONE 'America/New_York';
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  WITH ev AS (
    SELECT e.* FROM public.founding_events e
    WHERE e.created_at >= since AND e.created_at <= _until AND NOT e.is_test
      AND lower(e.session_id) !~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)'
      AND NOT EXISTS (SELECT 1 FROM public.reservations r WHERE r.is_test_row AND (r.session_id = e.session_id OR r.id = e.reservation_id))
  ),
  sess AS (
    SELECT session_id,
      min(created_at) AS started_at, max(created_at) AS last_at,
      (array_agg(src ORDER BY created_at) FILTER (WHERE src IS NOT NULL))[1] AS src,
      (array_agg(zip ORDER BY created_at) FILTER (WHERE zip IS NOT NULL))[1] AS zip,
      bool_or(event = 'reserved') AS reserved,
      bool_or(event = 'step' AND step IN ('services','sizes','price','reserve')) OR bool_or(event='reserved') AS s_zip,
      bool_or(event = 'step' AND step IN ('sizes','price','reserve')) OR bool_or(event='reserved') AS s_sizes,
      bool_or(event = 'step' AND step IN ('price','reserve')) OR bool_or(event='reserved') AS s_price,
      bool_or(event = 'step' AND step = 'reserve') OR bool_or(event='reserved') AS s_reserve,
      bool_or(event = 'submit_attempt') AS submitted,
      bool_or(event IN ('js_error','price_fallback','submit_failed') OR (event='price_fetch' AND detail->>'outcome'='fallback')) AS tech,
      bool_or(event = 'field_blur' AND detail->>'valid' = 'false') AS form_err,
      (array_agg(coalesce(step, '') ORDER BY created_at DESC) FILTER (WHERE event = 'step'))[1] AS last_step,
      (array_agg(detail->>'label' ORDER BY created_at DESC) FILTER (WHERE event = 'click'))[1] AS last_click,
      (array_agg(detail->>'field' ORDER BY created_at DESC) FILTER (WHERE event = 'field_blur' AND detail->>'valid'='false'))[1] AS bad_field,
      (array_agg(coalesce(detail->>'reason', detail->>'message', event) ORDER BY created_at DESC) FILTER (WHERE event IN ('js_error','price_fallback','submit_failed')))[1] AS tech_reason,
      count(*) FILTER (WHERE event = 'click') AS clicks
    FROM ev GROUP BY session_id
    HAVING bool_or(event = 'page_view')
  ),
  classified AS (
    SELECT s.*, coalesce(nullif(s.last_step, ''), 'zip') AS stop_step,
      extract(epoch FROM (s.last_at - s.started_at))::int AS seconds,
      CASE
        WHEN s.reserved THEN 'reserved'
        WHEN s.tech THEN 'technical: ' || coalesce(s.tech_reason, 'failure')
        WHEN s.submitted THEN 'tried to submit, did not finish'
        WHEN s.form_err THEN 'form problem: ' || coalesce(s.bad_field, 'field')
        WHEN s.clicks = 0 AND s.last_at - s.started_at < interval '10 seconds' THEN 'bounced (no interaction)'
        WHEN coalesce(nullif(s.last_step, ''), 'zip') = 'price' THEN 'saw price, left'
        WHEN coalesce(nullif(s.last_step, ''), 'zip') = 'reserve' THEN 'opened form, left'
        ELSE 'left on ' || coalesce(nullif(s.last_step, ''), 'zip') || ' step'
      END AS cause
    FROM sess s
  ),
  step_time AS (
    SELECT step, count(*) AS n, percentile_disc(0.5) WITHIN GROUP (ORDER BY ms) AS median_ms
    FROM ev WHERE event = 'step_leave' AND ms IS NOT NULL GROUP BY step
  ),
  clicks AS (
    SELECT step, detail->>'label' AS label, count(DISTINCT session_id) AS sessions
    FROM ev WHERE event = 'click' AND detail->>'label' IS NOT NULL GROUP BY 1, 2
  ),
  fields AS (
    SELECT detail->>'field' AS field, count(*) FILTER (WHERE event='field_focus') AS focuses,
      count(*) FILTER (WHERE event='field_blur' AND detail->>'valid'='false') AS invalid
    FROM ev WHERE event IN ('field_focus','field_blur') AND detail->>'field' IS NOT NULL GROUP BY 1
  ),
  prices AS (
    SELECT count(*) AS fetches,
      count(*) FILTER (WHERE detail->>'outcome' = 'ok') AS ok,
      count(*) FILTER (WHERE detail->>'outcome' = 'retry_ok') AS retry_ok,
      count(*) FILTER (WHERE detail->>'outcome' = 'fallback') AS fallback,
      percentile_disc(0.5) WITHIN GROUP (ORDER BY ms) AS p50_ms,
      percentile_disc(0.9) WITHIN GROUP (ORDER BY ms) AS p90_ms
    FROM ev WHERE event = 'price_fetch'
  )
  SELECT jsonb_build_object(
    'since', since, 'until', _until, 'generated_at', now(),
    'steps', jsonb_build_array(
      jsonb_build_object('key','landed','label','Landed','sessions',(SELECT count(*) FROM classified)),
      jsonb_build_object('key','zip','label','Picked ZIP','sessions',(SELECT count(*) FROM classified WHERE s_zip)),
      jsonb_build_object('key','sizes','label','Picked services','sessions',(SELECT count(*) FROM classified WHERE s_sizes)),
      jsonb_build_object('key','price','label','Saw price','sessions',(SELECT count(*) FROM classified WHERE s_price)),
      jsonb_build_object('key','reserve','label','Opened form','sessions',(SELECT count(*) FROM classified WHERE s_reserve)),
      jsonb_build_object('key','reserved','label','Reserved','sessions',(SELECT count(*) FROM classified WHERE reserved))),
    'causes', coalesce((SELECT jsonb_agg(jsonb_build_object('cause', cause, 'sessions', n) ORDER BY n DESC) FROM (SELECT cause, count(*) n FROM classified WHERE NOT reserved GROUP BY cause) c), '[]'::jsonb),
    'step_time', coalesce((SELECT jsonb_object_agg(step, jsonb_build_object('n', n, 'median_ms', median_ms)) FROM step_time WHERE step IS NOT NULL), '{}'::jsonb),
    'top_clicks', coalesce((SELECT jsonb_agg(x ORDER BY (x->>'sessions')::int DESC) FROM (SELECT jsonb_build_object('step', step, 'label', label, 'sessions', sessions) x FROM clicks ORDER BY sessions DESC LIMIT 15) t), '[]'::jsonb),
    'fields', coalesce((SELECT jsonb_agg(jsonb_build_object('field', field, 'focuses', focuses, 'invalid', invalid) ORDER BY invalid DESC, focuses DESC) FROM fields), '[]'::jsonb),
    'prices', (SELECT to_jsonb(p) FROM prices p),
    'tech_failures', (SELECT count(*) FROM ev WHERE event IN ('js_error','price_fallback','submit_failed')),
    'partial_leads', (SELECT count(*) FROM public.founding_partial_leads WHERE NOT is_test AND converted_reservation_id IS NULL AND created_at >= since),
    'hanger_scans_today', (SELECT count(DISTINCT e.session_id) FROM public.founding_events e WHERE e.event='page_view' AND NOT e.is_test AND e.src IN ('hanger-foot','hanger-front','hanger-ref') AND e.created_at >= day_start AND lower(e.session_id) !~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)'),
    'sessions', coalesce((SELECT jsonb_agg(jsonb_build_object('session', left(session_id, 8), 'started_at', started_at, 'src', src, 'zip', zip, 'stop_step', stop_step, 'seconds', seconds, 'cause', cause, 'last_click', last_click) ORDER BY started_at DESC) FROM (SELECT * FROM classified ORDER BY started_at DESC LIMIT 60) z), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_founding_dropoff(timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_founding_dropoff(timestamptz, timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_hanger_scans_today()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN public.has_role(auth.uid(), 'admin') OR auth.role() = 'service_role' THEN
    (SELECT count(DISTINCT e.session_id)::int FROM public.founding_events e
     WHERE e.event='page_view' AND NOT e.is_test AND e.src IN ('hanger-foot','hanger-front','hanger-ref')
       AND e.created_at >= date_trunc('day', now() AT TIME ZONE 'America/New_York') AT TIME ZONE 'America/New_York'
       AND lower(e.session_id) !~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)')
  ELSE 0 END
$$;
REVOKE ALL ON FUNCTION public.admin_hanger_scans_today() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_hanger_scans_today() TO authenticated, service_role;