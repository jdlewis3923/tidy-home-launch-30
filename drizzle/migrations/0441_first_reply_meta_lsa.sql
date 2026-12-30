-- First replies (owner-approved Dec 29 2026). The secret is generated in the database and never appears in code.
INSERT INTO public.app_settings (key, value)
VALUES ('lsa_intake_secret', to_jsonb(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')))
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.meta_lead_first_touch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  PERFORM public.call_edge_function('sales-desk', jsonb_build_object('mode', 'first_touch', 'lead_id', NEW.id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '[meta_lead_first_touch] %', sqlerrm;
  RETURN NULL;
END $function$;

REVOKE ALL ON FUNCTION public.meta_lead_first_touch() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER meta_lead_first_touch
AFTER INSERT ON public.leads
FOR EACH ROW
WHEN (NEW.source = 'meta_lead_form')
EXECUTE FUNCTION public.meta_lead_first_touch();