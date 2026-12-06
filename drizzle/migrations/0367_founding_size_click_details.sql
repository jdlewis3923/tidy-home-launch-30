CREATE OR REPLACE FUNCTION public.founding_event_sanitize()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE k text; clean jsonb := '{}'::jsonb;
BEGIN
  IF jsonb_typeof(NEW.detail) IS DISTINCT FROM 'object' THEN NEW.detail := '{}'::jsonb; END IF;
  FOR k IN SELECT jsonb_object_keys(NEW.detail) LOOP
    IF k = ANY (ARRAY['label','field','valid','outcome','source','reason','message','from','to','attempt','missing','count','service','size','frequency','bathrooms']) THEN
      clean := clean || jsonb_build_object(k, CASE WHEN jsonb_typeof(NEW.detail->k) = 'string' THEN to_jsonb(left(NEW.detail->>k, 160)) ELSE NEW.detail->k END);
    END IF;
  END LOOP;
  IF length(clean::text) > 1000 THEN clean := '{}'::jsonb; END IF;
  NEW.detail := clean;
  IF NEW.ms IS NOT NULL THEN NEW.ms := greatest(0, least(NEW.ms, 86400000)); END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.founding_event_sanitize() FROM PUBLIC, anon, authenticated;