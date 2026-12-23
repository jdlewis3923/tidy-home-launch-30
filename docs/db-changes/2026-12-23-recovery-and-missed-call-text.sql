-- REFERENCE ONLY (applied directly with query_database on 2026-12-23). NOT a migration. Live definitions after the change.

CREATE OR REPLACE FUNCTION public.founding_recovery_schedule(_lead uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE l public.founding_partial_leads; ch text; e164 text; k text; due timestamptz; lg text; st text;
BEGIN
  SELECT * INTO l FROM public.founding_partial_leads WHERE id = _lead;
  IF l.id IS NULL OR l.converted_reservation_id IS NOT NULL OR public.founding_hood(l.zip) IS NULL THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.founding_recovery_sends WHERE lead_id = l.id) THEN RETURN; END IF;
  -- Dec 23 2026: no founding recovery after the deadline, once the ZIP is full, or while the Sales desk owns the conversation.
  IF NOT public.founding_offer_open(l.zip) OR public.outreach_suppressed(l.phone, l.email) IS NOT NULL THEN RETURN; END IF;
  -- "Hold my price" already sends its own price text and +24h follow-up; never stack a second sequence.
  IF EXISTS (SELECT 1 FROM public.sms_outbox WHERE idempotency_key = 'price-text:' || l.id) THEN RETURN; END IF;
  IF l.sms_consent AND l.phone IS NOT NULL THEN ch := 'sms'; ELSIF l.email_consent AND l.email IS NOT NULL THEN ch := 'email'; ELSE RETURN; END IF;
  lg := coalesce(l.lang, 'en'); st := CASE WHEN l.is_test THEN 'dry_run' ELSE 'queued' END;
  e164 := CASE WHEN l.phone IS NULL THEN NULL ELSE '+' || CASE WHEN length(l.phone) = 10 THEN '1' || l.phone ELSE l.phone END END;
  FOREACH k IN ARRAY ARRAY['1h','24h'] LOOP
    due := public.tidy_sms_window(now() + CASE WHEN k = '1h' THEN interval '1 hour' ELSE interval '24 hours' END, 9);
    IF ch = 'sms' THEN
      INSERT INTO public.sms_outbox (to_phone_e164, body, idempotency_key, template_name, triggered_by, status, queued_reason, release_after, expires_at)
      VALUES (e164, public.founding_recovery_sms_body(k, lg, l.zip, l.services), 'recover-' || k || ':' || l.id, 'founding_recovery_' || k, 'founding_recovery', st, 'founding_recovery', due, least(due + interval '1 day', timestamp '2027-01-11 00:00:00' AT TIME ZONE 'America/New_York'))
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
END $function$
;

CREATE OR REPLACE FUNCTION public.missed_call_textback(_from text, _call_sid text, _reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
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
    VALUES (e164, E'Sorry we missed your call! This is Tidy Customer Care. What can we help you with? You can get your price or set up your membership right here by text.\n— Tidy Customer Care\nReply STOP to opt out',
      'missed-call:' || e164 || ':' || to_char(now() AT TIME ZONE 'America/New_York', 'YYYYMMDD'), 'missed_call_textback', 'twilio-voice', st, 'missed_call', rel, rel + interval '1 day')
    ON CONFLICT (idempotency_key) DO NOTHING;
  END IF;
  INSERT INTO public.integration_logs (source, event, status, detail)
  VALUES ('twilio', 'missed_call_textback', 'success', jsonb_build_object('queued', why IS NULL, 'skipped', why, 'reason', left(coalesce(_reason, ''), 40), 'call_sid', left(coalesce(_call_sid, ''), 40), 'last4', right(d, 4)));
  RETURN jsonb_build_object('queued', why IS NULL, 'skipped', why);
END $function$
;
