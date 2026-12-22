ALTER TABLE public.founding_events
  DROP CONSTRAINT founding_events_event_check;

ALTER TABLE public.founding_events
  ADD CONSTRAINT founding_events_event_check
  CHECK (event = ANY (ARRAY[
    'page_view'::text,
    'step'::text,
    'tap_to_call'::text,
    'reserved'::text,
    'out_of_area'::text,
    'price_fallback'::text,
    'step_leave'::text,
    'click'::text,
    'field_focus'::text,
    'field_blur'::text,
    'price_fetch'::text,
    'js_error'::text,
    'submit_attempt'::text,
    'submit_failed'::text,
    'page_leave'::text,
    'partial_saved'::text,
    'text_my_price_open'::text,
    'text_my_price_failed'::text,
    'text_my_price_saved'::text,
    'price_text_prompt_shown'::text,
    'price_text_prompt_dismissed'::text,
    'price_text_prompt_submitted'::text,
    'recovery_queued'::text,
    'recovery_sent'::text,
    'recovery_canceled'::text,
    'step_jump'::text,
    'faq_open'::text,
    'faq_question'::text,
    'address_estimate'::text,
    'car_waitlist_joined'::text,
    'service_selected'::text,
    'bundle_nudge_click'::text,
    'step_time'::text,
    'referral_share_click'::text,
    'referral_signup'::text,
    'referral_nudge_sent'::text,
    'price_cta_click'::text,
    'reserve_field_blur'::text,
    'reserve_submit_error'::text,
    'hold_price_shown'::text,
    'hold_price_saved'::text,
    'call_tap'::text,
    'text_tap'::text,
    'after_hours_swap_shown'::text,
    'services_dwell_ms'::text,
    'sizes_dwell_ms'::text,
    'repeated_tap'::text,
    'defaults_accepted'::text,
    'autosize_used'::text,
    'size_reselect'::text,
    'bath_bump'::text,
    'sizes_exit'::text,
    'quote_path_shown'::text,
    'hero_zip_tap'::text,
    'zip_step_tap'::text,
    'zip_exit'::text,
    'giveaway_banner_view'::text,
    'ad_zip_first_view'::text,
    'ad_first_screen_v2'::text,
    'submit_retry'::text,
    'first_screen'::text,
    'alive'::text,
    'web_vitals'::text,
    'booking_persisted'::text
  ]));

CREATE OR REPLACE FUNCTION public.founding_event_sanitize()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE k text; clean jsonb := '{}'::jsonb;
BEGIN
  IF jsonb_typeof(NEW.detail) IS DISTINCT FROM 'object' THEN NEW.detail := '{}'::jsonb; END IF;
  FOR k IN SELECT jsonb_object_keys(NEW.detail) LOOP
    IF k = ANY (ARRAY['label','field','valid','outcome','source','reason','message','from','to','attempt','missing','count','service','size','frequency','bathrooms','channel','kind','nav_ms','shell_ms','mount_ms','in_app','fcp','lcp','cls','inp','booking_id','updated']) THEN
      clean := clean || jsonb_build_object(k, CASE WHEN jsonb_typeof(NEW.detail->k) = 'string' THEN to_jsonb(left(NEW.detail->>k, 160)) ELSE NEW.detail->k END);
    END IF;
  END LOOP;
  IF length(clean::text) > 1000 THEN clean := '{}'::jsonb; END IF;
  NEW.detail := clean;
  IF NEW.ms IS NOT NULL THEN NEW.ms := greatest(0, least(NEW.ms, 86400000)); END IF;
  RETURN NEW;
END $function$;