CREATE OR REPLACE FUNCTION public.founding_event_mark_bot()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  NEW.user_agent := left(nullif(NEW.user_agent, ''), 300);
  NEW.is_bot := coalesce(NEW.is_bot, false) OR public.founding_event_is_bot_ua(NEW.user_agent);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.founding_event_mark_bot() FROM PUBLIC, anon, authenticated;