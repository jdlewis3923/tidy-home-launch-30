CREATE OR REPLACE FUNCTION public.founding_event_tech_alert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE what text;
BEGIN
  IF NEW.event = 'submit_failed' THEN RETURN NEW; END IF;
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
END $function$;

CREATE OR REPLACE FUNCTION public.founding_submit_failed_alert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  lead record;
  failure_detail jsonb;
  alert_body text;
BEGIN
  IF NEW.event <> 'submit_failed' OR coalesce(NEW.is_test, false) OR coalesce(NEW.is_bot, false) THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('founding_submit_failed:' || NEW.session_id));

  IF EXISTS (
    SELECT 1
    FROM public.admin_alerts a
    WHERE a.context->>'alert_source' = 'founding_submit_failed'
      AND a.context->>'session_id' = NEW.session_id
      AND a.created_at >= now() - interval '30 minutes'
  ) THEN
    RETURN NEW;
  END IF;

  SELECT p.first_name, p.phone
  INTO lead
  FROM public.founding_partial_leads p
  WHERE p.session_id = NEW.session_id;

  failure_detail := jsonb_build_object(
    'reason', NEW.detail->>'reason',
    'status', NEW.detail->>'status',
    'code', NEW.detail->>'code',
    'field', NEW.detail->>'field'
  );

  alert_body := concat_ws(E'\n',
    CASE WHEN coalesce(lead.first_name, '') <> '' THEN 'First name: ' || lead.first_name END,
    CASE WHEN coalesce(lead.phone, '') <> '' THEN 'Phone: ' || lead.phone END,
    'ZIP: ' || coalesce(nullif(NEW.zip, ''), 'unknown'),
    'lang: ' || coalesce(nullif(NEW.lang, ''), 'unknown'),
    'src: ' || coalesce(nullif(NEW.src, ''), 'unknown'),
    'session_id: ' || NEW.session_id,
    'detail: ' || failure_detail::text
  );

  INSERT INTO public.admin_alerts (
    alert_type, level, category, tier, title, body, context, dedupe_key
  ) VALUES (
    'reservations_critical',
    'critical',
    'reservations',
    'urgent',
    'Booking failed — call them',
    alert_body,
    jsonb_build_object(
      'alert_source', 'founding_submit_failed',
      'event', NEW.event,
      'session_id', NEW.session_id,
      'zip', NEW.zip,
      'lang', NEW.lang,
      'src', NEW.src,
      'detail', failure_detail,
      'customer_name', lead.first_name,
      'phone', lead.phone
    ),
    'founding_submit_failed:' || NEW.session_id || ':' || NEW.id::text
  )
  ON CONFLICT DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END $function$;

CREATE OR REPLACE TRIGGER founding_event_submit_failed_alert
AFTER INSERT ON public.founding_events
FOR EACH ROW
EXECUTE FUNCTION public.founding_submit_failed_alert();