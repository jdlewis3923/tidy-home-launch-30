-- Size-step signals (Dec 9 2026): size_reselect, bath_bump, sizes_exit, quote_path_shown.
ALTER TABLE public.founding_events DROP CONSTRAINT founding_events_event_check;
ALTER TABLE public.founding_events ADD CONSTRAINT founding_events_event_check CHECK (event = ANY (ARRAY['page_view','step','tap_to_call','reserved','out_of_area','price_fallback','step_leave','click','field_focus','field_blur','price_fetch','js_error','submit_attempt','submit_failed','page_leave','partial_saved','text_my_price_open','text_my_price_failed','text_my_price_saved','price_text_prompt_shown','price_text_prompt_dismissed','price_text_prompt_submitted','recovery_queued','recovery_sent','recovery_canceled','step_jump','faq_open','faq_question','address_estimate','car_waitlist_joined','service_selected','bundle_nudge_click','step_time','referral_share_click','referral_signup','referral_nudge_sent','price_cta_click','reserve_field_blur','reserve_submit_error','hold_price_shown','hold_price_saved','call_tap','text_tap','after_hours_swap_shown','services_dwell_ms','sizes_dwell_ms','repeated_tap','defaults_accepted','autosize_used','size_reselect','bath_bump','sizes_exit','quote_path_shown']));

-- Admin: funnel by source for today (Eastern) and the last 7 days, plus the Services/Size hesitation and Size-step signals; tests and bots excluded.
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
      bool_or(event = 'step' AND step = 'reserve') AS s_reserve,
      sum(ms) FILTER (WHERE event = 'services_dwell_ms') AS d_services,
      sum(ms) FILTER (WHERE event = 'sizes_dwell_ms') AS d_sizes,
      bool_or(event = 'repeated_tap') AS f_repeat,
      bool_or(event = 'defaults_accepted') AS f_defaults,
      bool_or(event = 'autosize_used') AS f_autosize,
      bool_or(event = 'size_reselect') AS f_reselect,
      bool_or(event = 'bath_bump') AS f_bath,
      bool_or(event = 'sizes_exit') AND NOT bool_or(event = 'step' AND step IN ('price','reserve')) AND NOT bool_or(event = 'reserved') AS f_exit,
      bool_or(event = 'quote_path_shown') AS f_quote
    FROM ev GROUP BY session_id
  ), tagged AS (
    SELECT *, CASE WHEN src ~* '^hanger' THEN 'hanger' WHEN src ~* '^(meta|fb|ig|facebook|instagram)' THEN 'meta' WHEN src IS NULL THEN 'direct' ELSE 'other' END AS grp FROM sess
  ), grouped AS (
    SELECT * FROM tagged
    UNION ALL
    SELECT session_id, started_at, src, reserved, s_services, s_sizes, s_price, s_reserve, d_services, d_sizes, f_repeat, f_defaults, f_autosize, f_reselect, f_bath, f_exit, f_quote, 'all' FROM tagged
  ), rows AS (
    SELECT w.win, g.grp,
      count(*) FILTER (WHERE t.session_id IS NOT NULL) AS zip,
      count(*) FILTER (WHERE t.s_services OR t.reserved) AS services,
      count(*) FILTER (WHERE t.s_sizes OR t.reserved) AS sizes,
      count(*) FILTER (WHERE t.s_price OR t.reserved) AS price,
      count(*) FILTER (WHERE t.s_reserve OR t.reserved) AS reserve,
      count(*) FILTER (WHERE t.reserved) AS reserved,
      round((percentile_cont(0.5) WITHIN GROUP (ORDER BY t.d_services) / 1000)::numeric)::int AS services_dwell_s,
      round((percentile_cont(0.5) WITHIN GROUP (ORDER BY t.d_sizes) / 1000)::numeric)::int AS sizes_dwell_s,
      count(*) FILTER (WHERE t.f_repeat) AS repeated_tap,
      count(*) FILTER (WHERE t.f_defaults) AS defaults_accepted,
      count(*) FILTER (WHERE t.f_autosize) AS autosize_used,
      count(*) FILTER (WHERE t.f_reselect) AS size_reselect,
      count(*) FILTER (WHERE t.f_bath) AS bath_bump,
      count(*) FILTER (WHERE t.f_exit) AS sizes_exit,
      count(*) FILTER (WHERE t.f_quote) AS quote_path_shown
    FROM (VALUES ('today'), ('week')) w(win)
    CROSS JOIN (VALUES ('hanger', 1), ('meta', 2), ('direct', 3), ('other', 4), ('all', 5)) g(grp, ord)
    LEFT JOIN grouped t ON t.grp = g.grp AND (w.win = 'week' OR t.started_at >= day_start)
    GROUP BY w.win, g.grp, g.ord ORDER BY w.win, g.ord
  )
  SELECT jsonb_build_object(
    'today', coalesce((SELECT jsonb_agg(to_jsonb(r) - 'win') FROM rows r WHERE r.win = 'today' AND r.grp <> 'all'), '[]'::jsonb),
    'week', coalesce((SELECT jsonb_agg(to_jsonb(r) - 'win') FROM rows r WHERE r.win = 'week' AND r.grp <> 'all'), '[]'::jsonb),
    'all_today', (SELECT to_jsonb(r) - 'win' FROM rows r WHERE r.win = 'today' AND r.grp = 'all'),
    'all_week', (SELECT to_jsonb(r) - 'win' FROM rows r WHERE r.win = 'week' AND r.grp = 'all')) INTO result;
  RETURN result;
END $function$;
REVOKE ALL ON FUNCTION public.admin_founding_funnel() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_founding_funnel() TO authenticated, service_role;