INSERT INTO public.app_settings(key, value) VALUES ('car_booking_enabled', 'false'::jsonb) ON CONFLICT (key) DO NOTHING;
CREATE POLICY "app_settings public car_booking read" ON public.app_settings FOR SELECT TO anon, authenticated USING (key = 'car_booking_enabled');

CREATE TABLE public.car_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  first_name text NOT NULL CHECK (char_length(first_name) BETWEEN 1 AND 80),
  phone text NOT NULL CHECK (phone ~ '^\+1\d{10}$'),
  zip text NOT NULL CHECK (zip ~ '^\d{5}$'),
  vehicle text NOT NULL CHECK (char_length(vehicle) BETWEEN 1 AND 120),
  lang text NOT NULL DEFAULT 'en' CHECK (lang IN ('en','es')),
  src text CHECK (src IS NULL OR char_length(src) <= 60),
  page text CHECK (page IS NULL OR char_length(page) <= 40),
  is_test boolean NOT NULL DEFAULT false,
  UNIQUE (phone)
);
GRANT SELECT ON public.car_waitlist TO authenticated;
GRANT ALL ON public.car_waitlist TO service_role;
ALTER TABLE public.car_waitlist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "car_waitlist admin read" ON public.car_waitlist FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.join_car_waitlist(_first text, _phone text, _zip text, _vehicle text, _lang text, _src text, _page text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d text := regexp_replace(coalesce(_phone,''), '\D', '', 'g');
BEGIN
  IF length(d) = 11 AND left(d,1) = '1' THEN d := substr(d,2); END IF;
  IF length(d) <> 10 OR coalesce(_zip,'') !~ '^\d{5}$' OR length(trim(coalesce(_first,''))) = 0 OR length(trim(coalesce(_vehicle,''))) = 0 THEN RETURN false; END IF;
  INSERT INTO public.car_waitlist(first_name, phone, zip, vehicle, lang, src, page, is_test)
  VALUES (left(trim(_first),80), '+1'||d, _zip, left(trim(_vehicle),120), CASE WHEN _lang = 'es' THEN 'es' ELSE 'en' END, left(nullif(_src,''),60), left(nullif(_page,''),40),
          lower(trim(_first)) LIKE 'test%' OR (auth.uid() IS NOT NULL AND public.has_role(auth.uid(), 'admin')))
  ON CONFLICT (phone) DO UPDATE SET first_name = EXCLUDED.first_name, zip = EXCLUDED.zip, vehicle = EXCLUDED.vehicle, lang = EXCLUDED.lang;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.join_car_waitlist(text,text,text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_car_waitlist(text,text,text,text,text,text,text) TO anon, authenticated, service_role;

CREATE TABLE public.quote_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  first_name text, phone text, email text, zip text,
  lang text NOT NULL DEFAULT 'en',
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_cents integer,
  url text NOT NULL,
  channels text[] NOT NULL DEFAULT '{}',
  sms_status text, email_status text,
  partial_lead_id uuid, reservation_id uuid, map_message_id uuid,
  estimate jsonb,
  is_test boolean NOT NULL DEFAULT false
);
GRANT SELECT ON public.quote_links TO authenticated;
GRANT ALL ON public.quote_links TO service_role;
ALTER TABLE public.quote_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "quote_links admin read" ON public.quote_links FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.assisted_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  status text NOT NULL DEFAULT 'pending_confirm' CHECK (status IN ('pending_confirm','confirmed','expired','canceled')),
  src text NOT NULL DEFAULT 'phone',
  token text NOT NULL UNIQUE CHECK (token ~ '^[a-f0-9]{48}$'),
  first_name text NOT NULL, last_name text NOT NULL, email text NOT NULL, phone text NOT NULL,
  street text NOT NULL, zip text NOT NULL, lang text NOT NULL DEFAULT 'en' CHECK (lang IN ('en','es')),
  payload jsonb NOT NULL,
  monthly_cents integer NOT NULL DEFAULT 0,
  text_ok boolean NOT NULL DEFAULT false,
  sent_at timestamptz, reminded_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  confirmed_at timestamptz, reservation_id uuid,
  is_test boolean NOT NULL DEFAULT false
);
GRANT SELECT ON public.assisted_reservations TO authenticated;
GRANT ALL ON public.assisted_reservations TO service_role;
ALTER TABLE public.assisted_reservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "assisted_reservations admin read" ON public.assisted_reservations FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.callback_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  target_kind text NOT NULL CHECK (target_kind IN ('lead','partial_lead','map_message','reservation','assisted_reservation','quote','other')),
  target_id text,
  customer_name text,
  customer_phone text NOT NULL,
  call_sid text, status text NOT NULL DEFAULT 'requested', error text,
  is_test boolean NOT NULL DEFAULT false
);
GRANT SELECT ON public.callback_calls TO authenticated;
GRANT ALL ON public.callback_calls TO service_role;
ALTER TABLE public.callback_calls ENABLE ROW LEVEL SECURITY;
CREATE POLICY "callback_calls admin read" ON public.callback_calls FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS size_estimate jsonb;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS size_estimate_source text;

ALTER TABLE public.founding_events DROP CONSTRAINT founding_events_event_check;
ALTER TABLE public.founding_events ADD CONSTRAINT founding_events_event_check CHECK (event = ANY (ARRAY['page_view','step','tap_to_call','reserved','out_of_area','price_fallback','step_leave','click','field_focus','field_blur','price_fetch','js_error','submit_attempt','submit_failed','page_leave','partial_saved','text_my_price_open','text_my_price_failed','text_my_price_saved','price_text_prompt_shown','price_text_prompt_dismissed','price_text_prompt_submitted','recovery_queued','recovery_sent','recovery_canceled','step_jump','faq_open','faq_question','address_estimate','car_waitlist_joined']));

SELECT cron.schedule('assisted-reservation-tick', '12 * * * *', $cron$SELECT public.call_edge_function('assisted-reservation', '{"action":"tick"}'::jsonb)$cron$);