ALTER TABLE public.founding_events DROP CONSTRAINT founding_events_event_check;
ALTER TABLE public.founding_events ADD CONSTRAINT founding_events_event_check CHECK (event = ANY (ARRAY['page_view','step','tap_to_call','reserved','out_of_area','price_fallback','step_leave','click','field_focus','field_blur','price_fetch','js_error','submit_attempt','submit_failed','page_leave','partial_saved','text_my_price_open','text_my_price_failed','text_my_price_saved','price_text_prompt_shown','price_text_prompt_dismissed','price_text_prompt_submitted','recovery_queued','recovery_sent','recovery_canceled','step_jump','faq_open','faq_question','address_estimate','car_waitlist_joined','service_selected','bundle_nudge_click','step_time','referral_share_click','referral_signup','referral_nudge_sent']));

DROP POLICY "Visitors log founding events" ON public.founding_events;
CREATE POLICY "Visitors log founding events" ON public.founding_events FOR INSERT TO anon, authenticated
  WITH CHECK (event NOT IN ('reserved','referral_signup','referral_nudge_sent') AND reservation_id IS NULL);

CREATE OR REPLACE FUNCTION public.founding_event_sanitize()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE k text; clean jsonb := '{}'::jsonb;
BEGIN
  IF jsonb_typeof(NEW.detail) IS DISTINCT FROM 'object' THEN NEW.detail := '{}'::jsonb; END IF;
  FOR k IN SELECT jsonb_object_keys(NEW.detail) LOOP
    IF k = ANY (ARRAY['label','field','valid','outcome','source','reason','message','from','to','attempt','missing','count','service','size','frequency','bathrooms','channel','kind']) THEN
      clean := clean || jsonb_build_object(k, CASE WHEN jsonb_typeof(NEW.detail->k) = 'string' THEN to_jsonb(left(NEW.detail->>k, 160)) ELSE NEW.detail->k END);
    END IF;
  END LOOP;
  IF length(clean::text) > 1000 THEN clean := '{}'::jsonb; END IF;
  NEW.detail := clean;
  IF NEW.ms IS NOT NULL THEN NEW.ms := greatest(0, least(NEW.ms, 86400000)); END IF;
  RETURN NEW;
END $function$;

CREATE TABLE public.referral_nudge_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('d3','d10')),
  email_status text NOT NULL DEFAULT 'pending',
  sms_status text NOT NULL DEFAULT 'pending',
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reservation_id, kind)
);
GRANT SELECT ON public.referral_nudge_sends TO authenticated;
GRANT ALL ON public.referral_nudge_sends TO service_role;
ALTER TABLE public.referral_nudge_sends ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read referral nudges" ON public.referral_nudge_sends FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.referral_nudges_due(_limit integer DEFAULT 40)
RETURNS TABLE(reservation_id uuid, kind text, created_at timestamptz, first_name text, email text, phone text, sms_consent boolean, lang text, referral_code text, src text, zip text, session_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT r.id, k.kind, r.created_at, r.first_name, r.email, r.phone, r.sms_consent, r.lang, r.referral_code, r.src, r.zip, r.session_id
  FROM public.reservations r
  CROSS JOIN LATERAL (SELECT CASE WHEN r.created_at <= now() - interval '10 days' THEN 'd10' WHEN r.created_at <= now() - interval '3 days' THEN 'd3' END AS kind) k
  WHERE k.kind IS NOT NULL AND NOT r.is_test_row AND r.status <> 'canceled' AND r.referral_code IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM public.reservations x WHERE NOT x.is_test_row AND x.status <> 'canceled'
                    AND (x.referred_by_reservation_id = r.id OR (r.user_id IS NOT NULL AND x.referred_by_user_id = r.user_id)))
    AND NOT EXISTS (SELECT 1 FROM public.referrals f WHERE r.user_id IS NOT NULL AND f.referrer_user_id = r.user_id)
    AND NOT EXISTS (SELECT 1 FROM public.referral_nudge_sends s WHERE s.reservation_id = r.id AND s.kind = k.kind)
  ORDER BY r.created_at
  LIMIT greatest(1, least(coalesce(_limit, 40), 200));
$$;
REVOKE EXECUTE ON FUNCTION public.referral_nudges_due(integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.referral_nudges_due(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_referral_counts()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE since timestamptz;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT coalesce((SELECT (value #>> '{}')::timestamptz FROM public.app_settings WHERE key = 'reporting_reset_at'), '-infinity'::timestamptz) INTO since;
  RETURN jsonb_build_object(
    'signups', (SELECT count(*) FROM public.reservations r WHERE NOT r.is_test_row AND r.status <> 'canceled' AND r.created_at >= since
                AND (r.referred_by_reservation_id IS NOT NULL OR r.referred_by_user_id IS NOT NULL)),
    'share_clicks', (SELECT count(*) FROM public.founding_events e WHERE e.event = 'referral_share_click' AND NOT e.is_test AND NOT e.is_bot AND e.created_at >= since),
    'by_channel', (SELECT coalesce(jsonb_object_agg(c, n), '{}'::jsonb) FROM (SELECT coalesce(e.detail->>'channel', 'other') c, count(*) n FROM public.founding_events e
                   WHERE e.event = 'referral_share_click' AND NOT e.is_test AND NOT e.is_bot AND e.created_at >= since GROUP BY 1) t),
    'nudges_sent', (SELECT count(*) FROM public.referral_nudge_sends s WHERE s.created_at >= since AND (s.email_status = 'sent' OR s.sms_status IN ('queued','sent')))
  );
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_referral_counts() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_referral_counts() TO authenticated, service_role;