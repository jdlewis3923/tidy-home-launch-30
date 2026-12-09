CREATE OR REPLACE FUNCTION public.founding_text_my_price(_session text, _first text, _phone text, _zip text, _services text[], _step text, _src text, _lang text, _price_cents integer)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE l public.founding_partial_leads; e164 text; lg text; st text;
BEGIN
  IF _price_cents IS NULL OR _price_cents NOT BETWEEN 100 AND 200000 THEN RETURN false; END IF;
  IF NOT public.founding_save_partial(_session, _first, NULL, NULL, _phone, _zip, _services, _step, _src, _lang, false, true) THEN RETURN false; END IF;
  UPDATE public.founding_partial_leads SET price_cents = _price_cents WHERE session_id = _session RETURNING * INTO l;
  IF l.id IS NULL OR l.phone IS NULL OR NOT l.sms_consent OR l.converted_reservation_id IS NOT NULL THEN RETURN true; END IF;
  e164 := '+' || CASE WHEN length(l.phone) = 10 THEN '1' || l.phone ELSE l.phone END;
  -- One price text per phone per day (abuse guard).
  IF EXISTS (SELECT 1 FROM public.sms_outbox WHERE to_phone_e164 = e164 AND template_name = 'founding_price_text' AND created_at > now() - interval '24 hours') THEN RETURN true; END IF;
  lg := coalesce(l.lang, 'en');
  st := CASE WHEN l.is_test THEN 'dry_run' ELSE 'queued' END;
  INSERT INTO public.sms_outbox (to_phone_e164, body, idempotency_key, template_name, triggered_by, status, queued_reason, release_after, expires_at)
  VALUES
    (e164, public.founding_price_text_body('first', lg, l.first_name, _price_cents), 'price-text:' || l.id, 'founding_price_text', 'founding_text_my_price', st, 'price_text', public.tidy_price_text_window(now()), now() + interval '2 days'),
    (e164, public.founding_price_text_body('followup', lg, l.first_name, _price_cents), 'price-text-24h:' || l.id, 'founding_price_text_followup', 'founding_text_my_price', st, 'price_text_followup', public.tidy_sms_window(now() + interval '24 hours', 9), now() + interval '3 days')
  ON CONFLICT (idempotency_key) DO NOTHING;
  -- The held price is this lead's whole sequence: withdraw the recovery pair queued when the lead was saved, unless one already went out.
  IF EXISTS (SELECT 1 FROM public.sms_outbox WHERE idempotency_key = 'price-text:' || l.id)
     AND NOT EXISTS (SELECT 1 FROM public.founding_recovery_sends WHERE lead_id = l.id AND status NOT IN ('queued', 'dry_run')) THEN
    UPDATE public.sms_outbox SET status = 'canceled', last_error = 'replaced_by_hold_price', updated_at = now()
      WHERE idempotency_key IN ('recover-1h:' || l.id, 'recover-24h:' || l.id) AND status IN ('queued', 'dry_run');
    UPDATE public.founding_recovery_sends SET status = 'canceled', updated_at = now(), detail = coalesce(detail, '{}'::jsonb) || jsonb_build_object('canceled', 'hold_price')
      WHERE lead_id = l.id AND status IN ('queued', 'dry_run');
  END IF;
  UPDATE public.founding_partial_leads SET followed_up_at = coalesce(followed_up_at, now()) WHERE id = l.id;
  RETURN true;
END $function$;