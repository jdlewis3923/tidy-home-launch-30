-- Sales desk (Dec 24 2026). Already applied to production by query; written idempotently so this migration is a no-op there.
CREATE TABLE IF NOT EXISTS public.sales_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL UNIQUE REFERENCES public.support_conversations(id) ON DELETE CASCADE,
  channel text NOT NULL, phone text, customer_name text, lang text,
  services text[] NOT NULL DEFAULT '{}', home_size text, quote_monthly_cents integer, membership_value_cents integer,
  zip text, in_area boolean, stage text, intent text, intent_score integer,
  buying_signals text[] NOT NULL DEFAULT '{}', objection_type text, objection_source text, objection_resolved boolean,
  explicit_decline boolean NOT NULL DEFAULT false, waitlist_requested boolean NOT NULL DEFAULT false, waitlist_consent boolean NOT NULL DEFAULT false,
  callback_priority integer, booked boolean NOT NULL DEFAULT false, booked_reservation_id uuid,
  last_customer_at timestamptz, last_tidy_at timestamptz, followups_sent integer NOT NULL DEFAULT 0, followup_stop_reason text,
  quality jsonb, quality_scored_at timestamptz, missed_opportunity text, recommendation text, analysis jsonb, analyzed_at timestamptz,
  is_test boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sales_conversations
  ADD COLUMN IF NOT EXISTS objections jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS priorities text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS callback_requested boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS unanswered_question text,
  ADD COLUMN IF NOT EXISTS plan jsonb,
  ADD COLUMN IF NOT EXISTS source text,
  ADD COLUMN IF NOT EXISTS first_inquiry_at timestamptz,
  ADD COLUMN IF NOT EXISTS booked_at timestamptz,
  ADD COLUMN IF NOT EXISTS alerted_at timestamptz;
CREATE TABLE IF NOT EXISTS public.sales_followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.support_conversations(id) ON DELETE CASCADE,
  kind text NOT NULL, body text NOT NULL, review jsonb, status text NOT NULL, detail jsonb, sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (conversation_id, kind)
);
ALTER TABLE public.sales_followups ADD COLUMN IF NOT EXISTS led_to_booking boolean;
CREATE TABLE IF NOT EXISTS public.sales_recoveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id text NOT NULL UNIQUE, lead_id uuid,
  phone text, first_name text, lang text, zip text, selections jsonb, failure text,
  status text NOT NULL DEFAULT 'open', body text, sms_key text, is_test boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.sales_learning (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), week_start date NOT NULL UNIQUE, summary jsonb, recommendations jsonb,
  status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sales_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_followups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_recoveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_learning ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS sales_conv_followup_idx ON public.sales_conversations (booked, followups_sent, last_customer_at);
CREATE INDEX IF NOT EXISTS sales_recoveries_status_idx ON public.sales_recoveries (status, created_at);
CREATE OR REPLACE FUNCTION public.sales_recovery_on_failed_submit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE l public.founding_partial_leads; rid uuid;
BEGIN
  IF NEW.event <> 'submit_failed' OR NEW.session_id IS NULL OR coalesce(NEW.is_bot,false) THEN RETURN NEW; END IF;
  SELECT * INTO l FROM public.founding_partial_leads WHERE session_id = NEW.session_id ORDER BY updated_at DESC LIMIT 1;
  INSERT INTO public.sales_recoveries (session_id, lead_id, phone, first_name, lang, zip, selections, failure, is_test)
  VALUES (NEW.session_id, l.id, l.phone, l.first_name, coalesce(l.lang, NEW.lang), coalesce(l.zip, NEW.zip),
          jsonb_build_object('services', l.services, 'price_cents', l.price_cents, 'last_step', l.last_step, 'sms_consent', l.sms_consent, 'email', l.email),
          left(coalesce(NEW.detail->>'reason',''), 200), coalesce(NEW.is_test,false) OR coalesce(l.is_test,false))
  ON CONFLICT (session_id) DO UPDATE SET failure = EXCLUDED.failure, updated_at = now()
    WHERE public.sales_recoveries.status = 'open'
  RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
    PERFORM public.cron_http_post('sales-desk-recover', 'sales-desk', jsonb_build_object('mode', 'recover', 'id', rid));
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sales_recovery_on_failed_submit ON public.founding_events;
CREATE TRIGGER sales_recovery_on_failed_submit AFTER INSERT ON public.founding_events
  FOR EACH ROW WHEN (NEW.event = 'submit_failed') EXECUTE FUNCTION public.sales_recovery_on_failed_submit();
INSERT INTO public.app_settings (key, value) VALUES ('sales_desk', '{"followups_send": false, "recovery_send": false, "callbacks_offer": false}'::jsonb) ON CONFLICT (key) DO NOTHING;
INSERT INTO public.app_settings (key, value) VALUES ('ad_spend', '{"total_cents": 0}'::jsonb) ON CONFLICT (key) DO NOTHING;
SELECT cron.schedule('sales-desk-tick', '5 * * * *', $c$SELECT public.cron_http_post('sales-desk-tick', 'sales-desk', '{"mode":"tick"}'::jsonb);$c$);
SELECT cron.schedule('sales-desk-nightly', '30 1 * * *', $c$SELECT public.cron_http_post('sales-desk-nightly', 'sales-desk', '{"mode":"nightly"}'::jsonb);$c$);
SELECT cron.schedule('sales-desk-weekly', '0 12 * * 1', $c$SELECT public.cron_http_post('sales-desk-weekly', 'sales-desk', '{"mode":"weekly"}'::jsonb);$c$);