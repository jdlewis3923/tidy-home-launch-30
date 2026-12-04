CREATE OR REPLACE FUNCTION public.founding_event_tech_alert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE what text;
BEGIN
  IF NEW.is_test OR NEW.event NOT IN ('js_error','price_fallback','submit_failed') THEN RETURN NEW; END IF;
  -- Never alert for test, agent, QA or admin sessions.
  IF lower(coalesce(NEW.session_id,'')) ~ '(^zz|(^|[^a-z])(test|qa|admin|agent|check|dryrun)([^a-z]|$))'
     OR EXISTS (SELECT 1 FROM public.founding_events e WHERE e.session_id = NEW.session_id AND e.is_test)
     OR EXISTS (SELECT 1 FROM public.reservations r WHERE r.is_test_row AND r.session_id = NEW.session_id)
     OR (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin'))
  THEN RETURN NEW; END IF;
  what := CASE NEW.event WHEN 'js_error' THEN 'A page error hit a real visitor on /founding'
    WHEN 'price_fallback' THEN 'Live prices failed for a real visitor on /founding (backup prices shown)'
    ELSE 'A real visitor''s reservation failed to submit on /founding' END;
  INSERT INTO public.admin_alerts (alert_type, level, category, tier, title, what, why_today, if_ignored, body, context, action_label, action_url, dedupe_key)
  VALUES ('founding_tech_failure', 'critical', 'site', 'urgent', what, what,
    'Door hangers are driving visitors to /founding right now',
    'Visitors may leave without reserving',
    coalesce(NEW.detail->>'reason', NEW.detail->>'message', ''),
    jsonb_build_object('event', NEW.event, 'session_id', NEW.session_id, 'src', NEW.src, 'zip', NEW.zip, 'step', NEW.step, 'detail', NEW.detail, 'is_test', false),
    'Open funnel', '/admin/funnel',
    'founding_tech:' || NEW.event || ':' || to_char(date_trunc('hour', NEW.created_at AT TIME ZONE 'America/New_York'), 'YYYY-MM-DD"T"HH24'))
  ON CONFLICT DO NOTHING;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.founding_event_tech_alert() FROM PUBLIC, anon, authenticated;
UPDATE public.admin_alerts SET context = context || '{"is_test":true}'::jsonb, resolved_at = coalesce(resolved_at, now())
WHERE alert_type = 'founding_tech_failure' AND context->>'session_id' ILIKE 'zz%';