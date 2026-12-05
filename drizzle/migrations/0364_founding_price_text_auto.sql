ALTER TABLE public.founding_partial_leads ADD COLUMN IF NOT EXISTS price_cents integer;

CREATE OR REPLACE FUNCTION public.tidy_price_text_window(_ts timestamptz)
RETURNS timestamptz LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT CASE
    WHEN extract(hour FROM _ts AT TIME ZONE 'America/New_York') BETWEEN 8 AND 20 THEN _ts
    WHEN extract(hour FROM _ts AT TIME ZONE 'America/New_York') < 8
      THEN (date_trunc('day', _ts AT TIME ZONE 'America/New_York') + interval '8 hours') AT TIME ZONE 'America/New_York'
    ELSE (date_trunc('day', _ts AT TIME ZONE 'America/New_York') + interval '1 day 8 hours') AT TIME ZONE 'America/New_York'
  END
$$;

CREATE OR REPLACE FUNCTION public.founding_price_text_body(_kind text, _lang text, _first text, _price_cents integer)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
DECLARE n text := left(trim(regexp_replace(coalesce(_first,''), '[^A-Za-z '' -]', '', 'g')), 12);
  p text := '$' || CASE WHEN _price_cents % 100 = 0 THEN (_price_cents/100)::text ELSE to_char(_price_cents/100.0, 'FM999990.00') END;
  link text := 'jointidy.co/founding?src=price-text'; b text;
BEGIN
  IF _lang = 'es' THEN
    b := CASE WHEN _kind = 'first'
      THEN 'Tidy: Hola' || CASE WHEN n <> '' THEN ' ' || n ELSE '' END || ', tu precio Founding Home es ' || p || '/mes y nunca sube. Reserva: ' || link || ' Responde STOP para salir'
      ELSE 'Tidy: Tu precio Founding Home de ' || p || '/mes sigue disponible. Cupos limitados por ZIP. Reserva: ' || link || ' Responde STOP para salir' END;
  ELSE
    b := CASE WHEN _kind = 'first'
      THEN 'Tidy: Hi' || CASE WHEN n <> '' THEN ' ' || n ELSE '' END || ', your Founding Home price is ' || p || '/mo and never rises. Reserve: ' || link || ' Reply STOP to opt out'
      ELSE 'Tidy: Your Founding Home price of ' || p || '/mo is still held. Spots per ZIP are limited. Reserve: ' || link || ' Reply STOP to opt out' END;
  END IF;
  RETURN b;
END $$;

CREATE OR REPLACE FUNCTION public.founding_text_my_price(
  _session text, _first text, _phone text, _zip text, _services text[], _step text, _src text, _lang text, _price_cents integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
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
    (e164, public.founding_price_text_body('followup', lg, l.first_name, _price_cents), 'price-text-48h:' || l.id, 'founding_price_text_followup', 'founding_text_my_price', st, 'price_text_followup', public.tidy_price_text_window(now() + interval '48 hours'), now() + interval '4 days')
  ON CONFLICT (idempotency_key) DO NOTHING;
  UPDATE public.founding_partial_leads SET followed_up_at = coalesce(followed_up_at, now()) WHERE id = l.id;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.founding_text_my_price(text,text,text,text,text[],text,text,text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.founding_text_my_price(text,text,text,text,text[],text,text,text,integer) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.founding_price_text_body(text,text,text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.founding_price_text_body(text,text,text,integer) TO service_role;

-- Reserving (by session, email or phone) marks the lead converted and cancels the 48h follow-up.
CREATE OR REPLACE FUNCTION public.founding_partial_mark_converted()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE ph text := nullif(right(regexp_replace(coalesce(NEW.phone,''), '\D', '', 'g'), 10), '');
BEGIN
  WITH c AS (
    UPDATE public.founding_partial_leads SET converted_reservation_id = NEW.id, updated_at = now()
    WHERE converted_reservation_id IS NULL
      AND ((NEW.session_id IS NOT NULL AND session_id = NEW.session_id) OR (NEW.email IS NOT NULL AND email = lower(NEW.email))
        OR (ph IS NOT NULL AND right(phone, 10) = ph))
    RETURNING id)
  UPDATE public.sms_outbox o SET status = 'canceled', last_error = 'reserved: follow-up not needed', updated_at = now()
  FROM c WHERE o.idempotency_key = 'price-text-48h:' || c.id AND o.status = 'queued';
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW;
END $$;