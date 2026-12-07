CREATE OR REPLACE FUNCTION public.founding_recovery_link(_kind text, _zip text, _lang text, _services text[]) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT 'jointidy.co/founding?src=recover-' || _kind || '&zip=' || _zip
    || CASE WHEN coalesce(array_length(_services, 1), 0) > 0 THEN '&svc=' || array_to_string(ARRAY(SELECT CASE x WHEN 'cleaning' THEN 'c' WHEN 'lawn' THEN 'l' WHEN 'detailing' THEN 'd' END FROM unnest(_services) x), ',') ELSE '' END
    || CASE WHEN _lang = 'es' THEN '&lang=es' ELSE '' END $$;