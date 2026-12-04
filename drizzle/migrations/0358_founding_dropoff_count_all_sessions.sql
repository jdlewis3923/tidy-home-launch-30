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
  ),
  classified AS (
    SELECT s.*, coalesce(nullif(s.last_step, ''), 'zip') AS stop_step,
      extract(epoch FROM (s.last_at - s.started_at))::int AS seconds,
      CASE
        WHEN s.reserved THEN 'reserved'
        WHEN s.tech THEN 'technical: ' || coalesce(s.tech_reason, 'failure')
        WHEN s.submitted THEN 'tried to submit, did not finish'
        WHEN s.form_err THEN 'form problem: ' || coalesce(s.bad_field, 'field')
        WHEN s.clicks = 0 AND s.last_step IS NULL AND s.last_at - s.started_at < interval '10 seconds' THEN 'bounced (no interaction)'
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
    'hanger_scans_today', (SELECT count(DISTINCT e.session_id) FROM public.founding_events e WHERE NOT e.is_test AND e.src IN ('hanger-foot','hanger-front','hanger-ref') AND e.created_at >= day_start AND lower(e.session_id) !~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)'),
    'sessions', coalesce((SELECT jsonb_agg(jsonb_build_object('session', left(session_id, 8), 'started_at', started_at, 'src', src, 'zip', zip, 'stop_step', stop_step, 'seconds', seconds, 'cause', cause, 'last_click', last_click) ORDER BY started_at DESC) FROM (SELECT * FROM classified ORDER BY started_at DESC LIMIT 60) z), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.admin_hanger_scans_today()
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $fn$
  SELECT CASE WHEN public.has_role(auth.uid(), 'admin') OR auth.role() = 'service_role' THEN
    (SELECT count(DISTINCT e.session_id)::int FROM public.founding_events e
     WHERE NOT e.is_test AND e.src IN ('hanger-foot','hanger-front','hanger-ref')
       AND e.created_at >= date_trunc('day', now() AT TIME ZONE 'America/New_York') AT TIME ZONE 'America/New_York'
       AND lower(e.session_id) !~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)')
  ELSE 0 END
$fn$;