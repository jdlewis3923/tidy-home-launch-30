ALTER TABLE public.email_send_log
  ADD COLUMN IF NOT EXISTS message_id text,
  ADD COLUMN IF NOT EXISTS recipient_email text,
  ADD COLUMN IF NOT EXISTS metadata jsonb,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
UPDATE public.email_send_log SET created_at = triggered_at WHERE created_at <> triggered_at;
ALTER TABLE public.email_send_log ALTER COLUMN channel SET DEFAULT 'email';
ALTER TABLE public.email_send_log ALTER COLUMN recipient DROP NOT NULL;
ALTER TABLE public.email_send_log DROP CONSTRAINT IF EXISTS email_send_log_status_check;
ALTER TABLE public.email_send_log ADD CONSTRAINT email_send_log_status_check CHECK (status = ANY (ARRAY['queued','sent','delivered','failed','bounced','pending','suppressed','complained','dlq']));
CREATE OR REPLACE FUNCTION public.email_send_log_fill_recipient() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.recipient IS NULL THEN NEW.recipient := NEW.recipient_email; END IF;
  IF NEW.recipient_email IS NULL THEN NEW.recipient_email := NEW.recipient; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS email_send_log_fill_recipient ON public.email_send_log;
CREATE TRIGGER email_send_log_fill_recipient BEFORE INSERT ON public.email_send_log FOR EACH ROW EXECUTE FUNCTION public.email_send_log_fill_recipient();