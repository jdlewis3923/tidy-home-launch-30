ALTER TABLE public.founding_events
  ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.founding_event_mark_test()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  NEW.is_test := coalesce(NEW.is_test, false)
    OR lower(NEW.session_id) ~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)'
    OR (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin'));
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.founding_event_mark_test() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS founding_event_mark_test ON public.founding_events;
CREATE TRIGGER founding_event_mark_test
BEFORE INSERT OR UPDATE OF session_id ON public.founding_events
FOR EACH ROW EXECUTE FUNCTION public.founding_event_mark_test();

UPDATE public.founding_events AS e
SET is_test = true
WHERE lower(e.session_id) ~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)'
   OR EXISTS (
     SELECT 1 FROM public.reservations AS r
     WHERE r.is_test_row
       AND (r.session_id = e.session_id OR r.id = e.reservation_id)
   );

INSERT INTO public.app_settings (key, value)
VALUES ('hanger_campaign_started_at', to_jsonb('2026-12-04T05:00:00Z'::text))
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.admin_hanger_funnel(
  _campaign_start timestamptz DEFAULT NULL,
  _now timestamptz DEFAULT now()
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  campaign_start timestamptz;
  p_name text;
  p_start timestamptz;
  period_report jsonb;
  result jsonb := '{}'::jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT coalesce(
    _campaign_start,
    (SELECT (s.value #>> '{}')::timestamptz FROM public.app_settings AS s WHERE s.key = 'hanger_campaign_started_at'),
    '2026-12-04T05:00:00Z'::timestamptz
  ) INTO campaign_start;

  FOR p_name, p_start IN
    SELECT * FROM (VALUES
      ('last_12h'::text, greatest(campaign_start, _now - interval '12 hours')),
      ('campaign'::text, campaign_start)
    ) AS periods(name, starts_at)
  LOOP
    WITH
    srcs(src, label, ord) AS (
      VALUES
        ('hanger-foot'::text, 'TOP reserve card'::text, 1),
        ('hanger-front'::text, 'BOTTOM navy bar'::text, 2),
        ('hanger-ref'::text, 'Back referral QR'::text, 3)
    ),
    valid_events AS (
      SELECT e.*
      FROM public.founding_events AS e
      WHERE e.created_at >= campaign_start
        AND e.created_at <= _now
        AND e.src IN ('hanger-foot', 'hanger-front', 'hanger-ref')
        AND NOT e.is_test
        AND lower(e.session_id) !~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)'
        AND NOT EXISTS (
          SELECT 1 FROM public.reservations AS r
          WHERE r.is_test_row
            AND (r.session_id = e.session_id OR r.id = e.reservation_id)
        )
    ),
    cohort AS (
      SELECT DISTINCT e.session_id, e.src
      FROM valid_events AS e
      WHERE e.event = 'page_view'
        AND e.created_at >= p_start
    ),
    flags AS (
      SELECT
        c.session_id,
        c.src,
        (SELECT e.zip FROM valid_events AS e
         WHERE e.session_id = c.session_id AND e.src = c.src AND e.zip IS NOT NULL
         ORDER BY e.created_at LIMIT 1) AS zip,
        EXISTS (
          SELECT 1 FROM valid_events AS e
          WHERE e.session_id = c.session_id AND e.src = c.src AND e.zip IS NOT NULL
            AND (e.event = 'reserved' OR (e.event = 'step' AND e.step IN ('services', 'sizes', 'price', 'reserve')))
        ) AS zip_picked,
        EXISTS (
          SELECT 1 FROM valid_events AS e
          WHERE e.session_id = c.session_id AND e.src = c.src
            AND (e.event = 'reserved' OR (e.event = 'step' AND e.step IN ('price', 'reserve')))
        ) AS reached_price,
        EXISTS (
          SELECT 1 FROM valid_events AS e
          WHERE e.session_id = c.session_id AND e.src = c.src
            AND (e.event = 'reserved' OR e.reservation_id IS NOT NULL)
        ) OR EXISTS (
          SELECT 1 FROM public.reservations AS r
          WHERE r.session_id = c.session_id AND r.src = c.src AND NOT r.is_test_row
        ) AS reservation_submitted
      FROM cohort AS c
    ),
    placement_reports AS (
      SELECT
        s.src,
        s.label,
        s.ord,
        count(f.session_id) AS scans,
        count(f.session_id) FILTER (WHERE f.zip_picked) AS zip_picked,
        count(f.session_id) FILTER (WHERE f.reached_price) AS reached_price,
        count(f.session_id) FILTER (WHERE f.reservation_submitted) AS reservation_submitted,
        (SELECT count(*) FROM public.reservations AS r
         WHERE r.src = s.src AND NOT r.is_test_row
           AND r.status NOT IN ('canceled', 'cancelled')
           AND r.created_at >= p_start AND r.created_at <= _now) AS attributed_reservations
      FROM srcs AS s
      LEFT JOIN flags AS f ON f.src = s.src
      GROUP BY s.src, s.label, s.ord
    ),
    placements AS (
      SELECT jsonb_agg(jsonb_build_object(
        'src', src,
        'label', label,
        'scans', scans,
        'zip_picked', zip_picked,
        'reached_price', reached_price,
        'reservation_submitted', reservation_submitted,
        'attributed_reservations', attributed_reservations
      ) ORDER BY ord) AS value
      FROM placement_reports
    ),
    totals AS (
      SELECT
        count(DISTINCT session_id) AS unique_scans,
        count(DISTINCT session_id) FILTER (WHERE zip_picked) AS zip_picked,
        count(DISTINCT session_id) FILTER (WHERE reached_price) AS reached_price,
        count(DISTINCT session_id) FILTER (WHERE reservation_submitted) AS reservation_submitted
      FROM flags
    ),
    zip_counts AS (
      SELECT zip, count(DISTINCT session_id) AS sessions
      FROM flags
      WHERE zip_picked AND zip IS NOT NULL
      GROUP BY zip
    )
    SELECT jsonb_build_object(
      'starts_at', p_start,
      'unique_scans', t.unique_scans,
      'zip_picked', t.zip_picked,
      'reached_price', t.reached_price,
      'reservation_submitted', t.reservation_submitted,
      'attributed_reservations', coalesce((SELECT sum(p.attributed_reservations) FROM placement_reports AS p), 0),
      'zips', coalesce((SELECT jsonb_object_agg(z.zip, z.sessions ORDER BY z.zip) FROM zip_counts AS z), '{}'::jsonb),
      'placements', placements.value
    ) INTO period_report
    FROM totals AS t, placements;

    result := result || jsonb_build_object(p_name, period_report);
  END LOOP;

  RETURN jsonb_build_object(
    'generated_at', _now,
    'campaign_start', campaign_start,
    'last_12h', result->'last_12h',
    'campaign', result->'campaign'
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_hanger_funnel(timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_hanger_funnel(timestamptz, timestamptz) TO authenticated, service_role;

COMMENT ON FUNCTION public.admin_hanger_funnel(timestamptz, timestamptz) IS
  'Admin-only real hanger scan cohorts. Printed mapping: hanger-foot=TOP reserve card; hanger-front=BOTTOM navy bar; hanger-ref=back referral QR.';