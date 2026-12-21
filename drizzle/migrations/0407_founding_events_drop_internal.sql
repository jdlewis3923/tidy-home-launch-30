CREATE OR REPLACE FUNCTION public.founding_event_drop_internal()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  -- Owner devices send nothing; this drops any row that still arrives marked internal.
  IF NEW.detail IS NOT NULL AND (NEW.detail->>'internal') = 'true' THEN RETURN NULL; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS founding_event_drop_internal ON public.founding_events;
CREATE TRIGGER founding_event_drop_internal BEFORE INSERT ON public.founding_events
FOR EACH ROW EXECUTE FUNCTION public.founding_event_drop_internal();