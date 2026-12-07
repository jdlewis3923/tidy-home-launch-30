ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS referral_code text, ADD COLUMN IF NOT EXISTS referred_by_code text, ADD COLUMN IF NOT EXISTS referred_by_reservation_id uuid, ADD COLUMN IF NOT EXISTS referred_by_user_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS reservations_referral_code_key ON public.reservations (referral_code) WHERE referral_code IS NOT NULL;

ALTER TABLE public.founding_events DROP CONSTRAINT IF EXISTS founding_events_event_check;
ALTER TABLE public.founding_events ADD CONSTRAINT founding_events_event_check CHECK (event = ANY (ARRAY['page_view','step','tap_to_call','reserved','out_of_area','price_fallback','step_leave','click','field_focus','field_blur','price_fetch','js_error','submit_attempt','submit_failed','page_leave','partial_saved','text_my_price_open','text_my_price_failed','text_my_price_saved','price_text_prompt_shown','price_text_prompt_dismissed','price_text_prompt_submitted','recovery_queued','recovery_sent','recovery_canceled']));

CREATE OR REPLACE FUNCTION public.reservation_referral_fill() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE c text; ref text := upper(trim(coalesce(NEW.referred_by_code, ''))); r record; p record;
BEGIN
  IF NEW.referral_code IS NULL THEN
    LOOP
      c := 'TIDY-' || upper(substr(translate(encode(gen_random_bytes(8), 'base64'), '+/=0O1Il', ''), 1, 5));
      EXIT WHEN length(c) = 10 AND NOT EXISTS (SELECT 1 FROM public.reservations WHERE referral_code = c) AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE referral_code = c);
    END LOOP;
    NEW.referral_code := c;
  END IF;
  IF ref <> '' AND NEW.referred_by_reservation_id IS NULL AND NEW.referred_by_user_id IS NULL THEN
    NEW.referred_by_code := left(ref, 20);
    SELECT id, email INTO r FROM public.reservations WHERE referral_code = ref LIMIT 1;
    IF r.id IS NOT NULL AND lower(r.email) <> lower(NEW.email) THEN NEW.referred_by_reservation_id := r.id; END IF;
    IF r.id IS NULL THEN
      SELECT user_id INTO p FROM public.profiles WHERE upper(referral_code) = ref LIMIT 1;
      IF p.user_id IS NOT NULL AND p.user_id IS DISTINCT FROM NEW.user_id THEN NEW.referred_by_user_id := p.user_id; END IF;
    END IF;
    IF NEW.referred_by_reservation_id IS NULL AND NEW.referred_by_user_id IS NULL THEN NEW.referred_by_code := NULL; END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS reservations_referral_fill ON public.reservations;
CREATE TRIGGER reservations_referral_fill BEFORE INSERT OR UPDATE OF referred_by_code ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.reservation_referral_fill();
UPDATE public.reservations SET referral_code = NULL WHERE false;
DO $$ DECLARE x record; c text; BEGIN
  FOR x IN SELECT id FROM public.reservations WHERE referral_code IS NULL LOOP
    LOOP
      c := 'TIDY-' || upper(substr(translate(encode(gen_random_bytes(8), 'base64'), '+/=0O1Il', ''), 1, 5));
      EXIT WHEN length(c) = 10 AND NOT EXISTS (SELECT 1 FROM public.reservations WHERE referral_code = c) AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE referral_code = c);
    END LOOP;
    UPDATE public.reservations SET referral_code = c WHERE id = x.id;
  END LOOP;
END $$;

CREATE TABLE IF NOT EXISTS public.founding_recovery_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.founding_partial_leads(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('2h','48h')),
  channel text NOT NULL CHECK (channel IN ('sms','email')),
  due_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','canceled','dry_run','failed')),
  sms_key text, detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  sent_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lead_id, kind)
);
GRANT SELECT ON public.founding_recovery_sends TO authenticated;
GRANT ALL ON public.founding_recovery_sends TO service_role;
ALTER TABLE public.founding_recovery_sends ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read recovery sends" ON public.founding_recovery_sends FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.founding_hood(_zip text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT CASE _zip WHEN '33156' THEN 'Pinecrest' WHEN '33183' THEN 'Kendall' WHEN '33186' THEN 'Kendall West' END $$;

CREATE OR REPLACE FUNCTION public.founding_recovery_link(_kind text, _zip text, _lang text, _services text[]) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT 'jointidy.co/founding?src=recover-' || _kind || '&zip=' || _zip
    || CASE WHEN coalesce(array_length(_services, 1), 0) > 0 THEN '&svc=' || array_to_string(_services, ',') ELSE '' END
    || CASE WHEN _lang = 'es' THEN '&lang=es' ELSE '' END $$;

CREATE OR REPLACE FUNCTION public.founding_recovery_sms_body(_kind text, _lang text, _zip text, _services text[]) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT CASE
    WHEN _kind = '2h' AND _lang = 'es' THEN 'Tidy: Tu precio fundador en ' || public.founding_hood(_zip) || ' está guardado: ' || public.founding_recovery_link(_kind, _zip, _lang, _services) || ' Responde STOP para salir'
    WHEN _kind = '2h' THEN 'Tidy: Your ' || public.founding_hood(_zip) || ' founding price is saved: ' || public.founding_recovery_link(_kind, _zip, _lang, _services) || ' Reply STOP to opt out'
    WHEN _lang = 'es' THEN 'Tidy: Los cupos fundadores en ' || public.founding_hood(_zip) || ' son solo 25. Tu precio: ' || public.founding_recovery_link(_kind, _zip, _lang, _services) || ' Responde STOP para salir'
    ELSE 'Tidy: Founding spots in ' || public.founding_hood(_zip) || ' are limited to 25. Your price: ' || public.founding_recovery_link(_kind, _zip, _lang, _services) || ' Reply STOP to opt out' END $$;

-- Queues the +2h/+48h follow-ups once per lead. SMS needs SMS consent; otherwise email needs email consent.
CREATE OR REPLACE FUNCTION public.founding_recovery_schedule(_lead uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE l public.founding_partial_leads; ch text; e164 text; k text; due timestamptz; lg text; st text;
BEGIN
  SELECT * INTO l FROM public.founding_partial_leads WHERE id = _lead;
  IF l.id IS NULL OR l.converted_reservation_id IS NOT NULL OR public.founding_hood(l.zip) IS NULL THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.founding_recovery_sends WHERE lead_id = l.id) THEN RETURN; END IF;
  -- "Text me my price" already sends its own +48h follow-up; never stack a second sequence.
  IF EXISTS (SELECT 1 FROM public.sms_outbox WHERE idempotency_key = 'price-text:' || l.id) THEN RETURN; END IF;
  IF l.sms_consent AND l.phone IS NOT NULL THEN ch := 'sms'; ELSIF l.email_consent AND l.email IS NOT NULL THEN ch := 'email'; ELSE RETURN; END IF;
  lg := coalesce(l.lang, 'en'); st := CASE WHEN l.is_test THEN 'dry_run' ELSE 'queued' END;
  e164 := CASE WHEN l.phone IS NULL THEN NULL ELSE '+' || CASE WHEN length(l.phone) = 10 THEN '1' || l.phone ELSE l.phone END END;
  FOREACH k IN ARRAY ARRAY['2h','48h'] LOOP
    due := now() + CASE WHEN k = '2h' THEN interval '2 hours' ELSE interval '48 hours' END;
    IF ch = 'sms' THEN
      due := public.tidy_price_text_window(due);
      INSERT INTO public.sms_outbox (to_phone_e164, body, idempotency_key, template_name, triggered_by, status, queued_reason, release_after, expires_at)
      VALUES (e164, public.founding_recovery_sms_body(k, lg, l.zip, l.services), 'recover-' || k || ':' || l.id, 'founding_recovery_' || k, 'founding_recovery', st, 'founding_recovery', due, due + interval '1 day')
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
END $$;
REVOKE ALL ON FUNCTION public.founding_recovery_schedule(uuid) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.founding_save_partial(_session text, _first text, _last text, _email text, _phone text, _zip text, _services text[], _step text, _src text, _lang text, _email_consent boolean, _sms_consent boolean)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE em text := nullif(lower(trim(left(_email, 254))), ''); ph text := nullif(regexp_replace(coalesce(_phone,''), '\D', '', 'g'), ''); lid uuid;
BEGIN
  IF _session IS NULL OR char_length(_session) NOT BETWEEN 8 AND 64 THEN RETURN false; END IF;
  IF nullif(trim(_first), '') IS NULL THEN RETURN false; END IF;
  IF em IS NOT NULL AND em !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' THEN em := NULL; END IF;
  IF ph IS NOT NULL AND length(ph) NOT BETWEEN 10 AND 11 THEN ph := NULL; END IF;
  IF em IS NULL AND ph IS NULL THEN RETURN false; END IF;
  INSERT INTO public.founding_partial_leads AS p (session_id, first_name, last_name, email, phone, zip, services, last_step, src, lang, email_consent, sms_consent, is_test)
  VALUES (_session, left(trim(_first), 80), left(nullif(trim(_last), ''), 80), em, ph,
    CASE WHEN _zip ~ '^\d{5}$' THEN _zip END, coalesce(_services[1:3], '{}'), left(_step, 40), left(_src, 60),
    CASE WHEN _lang IN ('en','es') THEN _lang END, coalesce(_email_consent, false), coalesce(_sms_consent, false),
    lower(_session) ~ '(^|[^a-z])(test|qa|admin|agent)([^a-z]|$)' OR coalesce(em, '') LIKE 'agent-test+%@example.com'
      OR (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin')))
  ON CONFLICT (session_id) DO UPDATE SET first_name = EXCLUDED.first_name, last_name = coalesce(EXCLUDED.last_name, p.last_name),
    email = coalesce(EXCLUDED.email, p.email), phone = coalesce(EXCLUDED.phone, p.phone), zip = coalesce(EXCLUDED.zip, p.zip),
    services = EXCLUDED.services, last_step = EXCLUDED.last_step, email_consent = EXCLUDED.email_consent, sms_consent = EXCLUDED.sms_consent,
    is_test = p.is_test OR EXCLUDED.is_test, updated_at = now()
  WHERE p.converted_reservation_id IS NULL
  RETURNING id INTO lid;
  IF lid IS NOT NULL THEN PERFORM public.founding_recovery_schedule(lid); END IF;
  RETURN true;
END $function$;

CREATE OR REPLACE FUNCTION public.founding_partial_mark_converted() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE ph text := nullif(right(regexp_replace(coalesce(NEW.phone,''), '\D', '', 'g'), 10), '');
BEGIN
  WITH c AS (
    UPDATE public.founding_partial_leads SET converted_reservation_id = NEW.id, updated_at = now()
    WHERE converted_reservation_id IS NULL
      AND ((NEW.session_id IS NOT NULL AND session_id = NEW.session_id) OR (NEW.email IS NOT NULL AND email = lower(NEW.email))
        OR (ph IS NOT NULL AND right(phone, 10) = ph))
    RETURNING id),
  o AS (
    UPDATE public.sms_outbox o SET status = 'canceled', last_error = 'reserved: follow-up not needed', updated_at = now()
    FROM c WHERE o.idempotency_key IN ('price-text-48h:' || c.id, 'recover-2h:' || c.id, 'recover-48h:' || c.id) AND o.status = 'queued' RETURNING o.id)
  UPDATE public.founding_recovery_sends r SET status = 'canceled', updated_at = now(), detail = r.detail || '{"reason":"reserved"}'::jsonb
  FROM c WHERE r.lead_id = c.id AND r.status IN ('queued','dry_run');
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW;
END $function$;

-- Owner digest: per-ZIP door-hanger counts plus Nextdoor and Facebook-group sources, real visitors only.
CREATE OR REPLACE FUNCTION public.admin_source_zip_counts(_since timestamptz) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH ev AS (
    SELECT session_id, src, zip, event, step FROM public.founding_events
    WHERE created_at >= _since AND coalesce(is_test, false) = false AND coalesce(is_bot, false) = false
      AND (src ILIKE 'hanger-%' OR src ILIKE 'nd-%' OR src ILIKE 'fbg-%')),
  s AS (
    SELECT session_id,
      CASE WHEN bool_or(src ILIKE 'hanger-%') THEN 'hanger' WHEN bool_or(src ILIKE 'nd-%') THEN 'nextdoor' ELSE 'facebook_groups' END AS grp,
      (array_agg(zip ORDER BY zip IS NULL) FILTER (WHERE zip IS NOT NULL))[1] AS zip,
      bool_or(event = 'page_view') AS scanned,
      bool_or(zip IS NOT NULL OR step IN ('services','sizes','price','reserve')) AS started
    FROM ev GROUP BY session_id),
  res AS (
    SELECT CASE WHEN src ILIKE 'hanger-%' THEN 'hanger' WHEN src ILIKE 'nd-%' THEN 'nextdoor' ELSE 'facebook_groups' END AS grp, zip
    FROM public.reservations WHERE created_at >= _since AND is_test_row = false AND status <> 'canceled'
      AND (src ILIKE 'hanger-%' OR src ILIKE 'nd-%' OR src ILIKE 'fbg-%')),
  keys AS (SELECT grp, coalesce(zip, 'no ZIP yet') z FROM s UNION SELECT grp, zip FROM res),
  rows AS (
    SELECT k.grp, k.z,
      (SELECT count(*) FROM s WHERE s.grp = k.grp AND coalesce(s.zip, 'no ZIP yet') = k.z AND s.scanned) scans,
      (SELECT count(*) FROM s WHERE s.grp = k.grp AND coalesce(s.zip, 'no ZIP yet') = k.z AND s.started) starts,
      (SELECT count(*) FROM res r WHERE r.grp = k.grp AND r.zip = k.z) reservations
    FROM keys k)
  SELECT coalesce(jsonb_object_agg(grp, zips), '{}'::jsonb) FROM (
    SELECT grp, jsonb_object_agg(z, jsonb_build_object('scans', scans, 'starts', starts, 'reservations', reservations)) zips FROM rows GROUP BY grp) g $$;
REVOKE ALL ON FUNCTION public.admin_source_zip_counts(timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_source_zip_counts(timestamptz) TO service_role;