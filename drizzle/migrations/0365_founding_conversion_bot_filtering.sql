ALTER TABLE public.founding_events
  ADD COLUMN IF NOT EXISTS user_agent text,
  ADD COLUMN IF NOT EXISTS is_bot boolean NOT NULL DEFAULT false;

ALTER TABLE public.founding_events DROP CONSTRAINT IF EXISTS founding_events_event_check;
ALTER TABLE public.founding_events ADD CONSTRAINT founding_events_event_check CHECK (event = ANY (ARRAY[
  'page_view','step','tap_to_call','reserved','out_of_area','price_fallback',
  'step_leave','click','field_focus','field_blur','price_fetch','js_error','submit_attempt','submit_failed','page_leave','partial_saved',
  'text_my_price_open','text_my_price_failed','text_my_price_saved',
  'price_text_prompt_shown','price_text_prompt_dismissed','price_text_prompt_submitted'
]));

CREATE INDEX IF NOT EXISTS founding_events_session_created_idx ON public.founding_events (session_id, created_at);
CREATE INDEX IF NOT EXISTS founding_events_src_created_idx ON public.founding_events (src, created_at);

CREATE OR REPLACE FUNCTION public.founding_event_is_bot_ua(ua text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT coalesce(ua, '') ~* 'facebookexternalhit|meta-externalagent|facebot|googlebot|adsbot|bingbot|headlesschrome|headless|phantomjs|lighthouse|pagespeed'
$$;
REVOKE ALL ON FUNCTION public.founding_event_is_bot_ua(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.founding_event_is_bot_ua(text) TO service_role;

CREATE OR REPLACE FUNCTION public.founding_event_mark_bot()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  NEW.user_agent := left(nullif(NEW.user_agent, ''), 300);
  NEW.is_bot := coalesce(NEW.is_bot, false) OR public.founding_event_is_bot_ua(NEW.user_agent);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.founding_event_mark_bot() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS founding_event_mark_bot ON public.founding_events;
CREATE TRIGGER founding_event_mark_bot BEFORE INSERT OR UPDATE OF user_agent ON public.founding_events
FOR EACH ROW EXECUTE FUNCTION public.founding_event_mark_bot();

CREATE OR REPLACE FUNCTION public.founding_refresh_burst_bots(_session text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  WITH target AS (
    SELECT min(created_at) AS started_at,
      (array_agg(src ORDER BY created_at) FILTER (WHERE src IS NOT NULL))[1] AS src
    FROM public.founding_events WHERE session_id = _session
  ), nearby AS (
    SELECT DISTINCT e.session_id
    FROM public.founding_events e, target t
    WHERE t.started_at IS NOT NULL
      AND e.src IS NOT DISTINCT FROM t.src
      AND e.created_at BETWEEN t.started_at - interval '15 seconds' AND t.started_at + interval '15 seconds'
  ), stats AS (
    SELECT e.session_id, min(e.created_at) AS started_at,
      NOT bool_or(e.event = 'click') AS no_clicks,
      bool_and(e.event IN ('page_view','price_fetch','page_leave')) AS passive_only
    FROM public.founding_events e
    JOIN nearby n ON n.session_id = e.session_id
    GROUP BY e.session_id
  ), eligible AS (
    SELECT s.session_id FROM stats s
    WHERE s.no_clicks AND s.passive_only
      AND (SELECT count(*) FROM stats o
           WHERE o.no_clicks AND o.passive_only
             AND abs(extract(epoch FROM (o.started_at - s.started_at))) <= 15) >= 3
  )
  UPDATE public.founding_events e
  SET is_bot = public.founding_event_is_bot_ua(e.user_agent) OR e.session_id IN (SELECT session_id FROM eligible)
  WHERE e.session_id IN (SELECT session_id FROM nearby);
END $$;
REVOKE ALL ON FUNCTION public.founding_refresh_burst_bots(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.founding_refresh_burst_bots(text) TO service_role;

CREATE OR REPLACE FUNCTION public.founding_event_refresh_bots()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM public.founding_refresh_burst_bots(NEW.session_id);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.founding_event_refresh_bots() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS founding_event_refresh_bots ON public.founding_events;
CREATE TRIGGER founding_event_refresh_bots AFTER INSERT ON public.founding_events
FOR EACH ROW EXECUTE FUNCTION public.founding_event_refresh_bots();

CREATE OR REPLACE FUNCTION public.founding_event_tech_alert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE what text;
BEGIN
  IF NEW.is_test OR NEW.is_bot OR NEW.event NOT IN ('js_error','price_fallback','submit_failed') THEN RETURN NEW; END IF;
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

WITH stats AS (
  SELECT session_id, min(created_at) AS started_at,
    (array_agg(src ORDER BY created_at) FILTER (WHERE src IS NOT NULL))[1] AS src,
    NOT bool_or(event = 'click') AS no_clicks,
    bool_and(event IN ('page_view','price_fetch','page_leave')) AS passive_only
  FROM public.founding_events GROUP BY session_id
), eligible AS (
  SELECT s.session_id FROM stats s
  WHERE s.no_clicks AND s.passive_only
    AND (SELECT count(*) FROM stats o
         WHERE o.no_clicks AND o.passive_only AND o.src IS NOT DISTINCT FROM s.src
           AND abs(extract(epoch FROM (o.started_at - s.started_at))) <= 15) >= 3
)
UPDATE public.founding_events e
SET is_bot = public.founding_event_is_bot_ua(e.user_agent) OR e.session_id IN (SELECT session_id FROM eligible);

CREATE OR REPLACE FUNCTION public.admin_founding_dropoff(_since timestamptz, _until timestamptz, _include_bots boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE since timestamptz := coalesce(_since, now() - interval '24 hours'); result jsonb; day_start timestamptz := date_trunc('day', now() AT TIME ZONE 'America/New_York') AT TIME ZONE 'America/New_York';
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  WITH ev AS (
    SELECT e.* FROM public.founding_events e
    WHERE e.created_at >= since AND e.created_at <= _until AND NOT e.is_test
      AND (_include_bots OR NOT e.is_bot)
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
    'hanger_scans_today', (SELECT count(DISTINCT e.session_id) FROM public.founding_events e WHERE NOT e.is_test AND (_include_bots OR NOT e.is_bot) AND e.src IN ('hanger-foot','hanger-front','hanger-ref') AND e.created_at >= day_start AND lower(e.session_id) !~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)'),
    'sessions', coalesce((SELECT jsonb_agg(jsonb_build_object('session', left(session_id, 8), 'started_at', started_at, 'src', src, 'zip', zip, 'stop_step', stop_step, 'seconds', seconds, 'cause', cause, 'last_click', last_click) ORDER BY started_at DESC) FROM (SELECT * FROM classified ORDER BY started_at DESC LIMIT 60) z), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_founding_dropoff(timestamptz, timestamptz, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_founding_dropoff(timestamptz, timestamptz, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_founding_dropoff(_since timestamptz DEFAULT NULL, _until timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT public.admin_founding_dropoff(coalesce(_since, now() - interval '24 hours'), coalesce(_until, now()), false)
$$;
REVOKE ALL ON FUNCTION public.admin_founding_dropoff(timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_founding_dropoff(timestamptz, timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_hanger_funnel(_campaign_start timestamptz, _now timestamptz, _include_bots boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE campaign_start timestamptz; p_name text; p_start timestamptz; period_report jsonb; result jsonb := '{}'::jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT coalesce(_campaign_start,
    (SELECT (s.value #>> '{}')::timestamptz FROM public.app_settings AS s WHERE s.key = 'hanger_campaign_started_at'),
    '2026-12-04T05:00:00Z'::timestamptz) INTO campaign_start;
  FOR p_name, p_start IN SELECT * FROM (VALUES
    ('last_12h'::text, greatest(campaign_start, _now - interval '12 hours')),
    ('campaign'::text, campaign_start)) AS periods(name, starts_at)
  LOOP
    WITH srcs(src, label, ord) AS (VALUES
      ('hanger-foot'::text, 'TOP reserve card'::text, 1),
      ('hanger-front'::text, 'BOTTOM navy bar'::text, 2),
      ('hanger-ref'::text, 'Back referral QR'::text, 3)),
    valid_events AS (
      SELECT e.* FROM public.founding_events AS e
      WHERE e.created_at >= campaign_start AND e.created_at <= _now
        AND e.src IN ('hanger-foot', 'hanger-front', 'hanger-ref')
        AND NOT e.is_test AND (_include_bots OR NOT e.is_bot)
        AND lower(e.session_id) !~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)'
        AND NOT EXISTS (SELECT 1 FROM public.reservations AS r WHERE r.is_test_row AND (r.session_id = e.session_id OR r.id = e.reservation_id))),
    cohort AS (SELECT DISTINCT e.session_id, e.src FROM valid_events AS e WHERE e.event = 'page_view' AND e.created_at >= p_start),
    flags AS (
      SELECT c.session_id, c.src,
        (SELECT e.zip FROM valid_events AS e WHERE e.session_id = c.session_id AND e.src = c.src AND e.zip IS NOT NULL ORDER BY e.created_at LIMIT 1) AS zip,
        EXISTS (SELECT 1 FROM valid_events AS e WHERE e.session_id = c.session_id AND e.src = c.src AND e.zip IS NOT NULL AND (e.event = 'reserved' OR (e.event = 'step' AND e.step IN ('services', 'sizes', 'price', 'reserve')))) AS zip_picked,
        EXISTS (SELECT 1 FROM valid_events AS e WHERE e.session_id = c.session_id AND e.src = c.src AND (e.event = 'reserved' OR (e.event = 'step' AND e.step IN ('price', 'reserve')))) AS reached_price,
        EXISTS (SELECT 1 FROM valid_events AS e WHERE e.session_id = c.session_id AND e.src = c.src AND (e.event = 'reserved' OR e.reservation_id IS NOT NULL))
          OR EXISTS (SELECT 1 FROM public.reservations AS r WHERE r.session_id = c.session_id AND r.src = c.src AND NOT r.is_test_row) AS reservation_submitted
      FROM cohort AS c),
    placement_reports AS (
      SELECT s.src, s.label, s.ord, count(f.session_id) AS scans,
        count(f.session_id) FILTER (WHERE f.zip_picked) AS zip_picked,
        count(f.session_id) FILTER (WHERE f.reached_price) AS reached_price,
        count(f.session_id) FILTER (WHERE f.reservation_submitted) AS reservation_submitted,
        (SELECT count(*) FROM public.reservations AS r WHERE r.src = s.src AND NOT r.is_test_row AND r.status NOT IN ('canceled', 'cancelled') AND r.created_at >= p_start AND r.created_at <= _now) AS attributed_reservations
      FROM srcs AS s LEFT JOIN flags AS f ON f.src = s.src GROUP BY s.src, s.label, s.ord),
    placements AS (SELECT jsonb_agg(jsonb_build_object('src', src, 'label', label, 'scans', scans, 'zip_picked', zip_picked, 'reached_price', reached_price, 'reservation_submitted', reservation_submitted, 'attributed_reservations', attributed_reservations) ORDER BY ord) AS value FROM placement_reports),
    totals AS (SELECT count(DISTINCT session_id) AS unique_scans,
      count(DISTINCT session_id) FILTER (WHERE zip_picked) AS zip_picked,
      count(DISTINCT session_id) FILTER (WHERE reached_price) AS reached_price,
      count(DISTINCT session_id) FILTER (WHERE reservation_submitted) AS reservation_submitted FROM flags),
    zip_counts AS (SELECT zip, count(DISTINCT session_id) AS sessions FROM flags WHERE zip_picked AND zip IS NOT NULL GROUP BY zip)
    SELECT jsonb_build_object('starts_at', p_start, 'unique_scans', t.unique_scans, 'zip_picked', t.zip_picked,
      'reached_price', t.reached_price, 'reservation_submitted', t.reservation_submitted,
      'attributed_reservations', coalesce((SELECT sum(p.attributed_reservations) FROM placement_reports AS p), 0),
      'zips', coalesce((SELECT jsonb_object_agg(z.zip, z.sessions ORDER BY z.zip) FROM zip_counts AS z), '{}'::jsonb),
      'placements', placements.value) INTO period_report FROM totals AS t, placements;
    result := result || jsonb_build_object(p_name, period_report);
  END LOOP;
  RETURN jsonb_build_object('generated_at', _now, 'campaign_start', campaign_start, 'last_12h', result->'last_12h', 'campaign', result->'campaign');
END $$;
REVOKE ALL ON FUNCTION public.admin_hanger_funnel(timestamptz, timestamptz, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_hanger_funnel(timestamptz, timestamptz, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_hanger_funnel(_campaign_start timestamptz DEFAULT NULL, _now timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT public.admin_hanger_funnel(_campaign_start, coalesce(_now, now()), false)
$$;
REVOKE ALL ON FUNCTION public.admin_hanger_funnel(timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_hanger_funnel(timestamptz, timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_hanger_scans_today()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $fn$
  SELECT CASE WHEN public.has_role(auth.uid(), 'admin') OR auth.role() = 'service_role' THEN
    (SELECT count(DISTINCT e.session_id)::int FROM public.founding_events e
     WHERE NOT e.is_test AND NOT e.is_bot AND e.src IN ('hanger-foot','hanger-front','hanger-ref')
       AND e.created_at >= date_trunc('day', now() AT TIME ZONE 'America/New_York') AT TIME ZONE 'America/New_York'
       AND lower(e.session_id) !~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)')
  ELSE 0 END
$fn$;
REVOKE ALL ON FUNCTION public.admin_hanger_scans_today() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_hanger_scans_today() TO authenticated, service_role;