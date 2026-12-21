DO $$ DECLARE d text; BEGIN SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE proname='lifecycle_apply_go_live' AND pronamespace='public'::regnamespace;
d:=replace(d,'  RETURN jsonb_build_object',E'  INSERT INTO app_settings(key,value) SELECT ''lifecycle_live_stages'',to_jsonb(coalesce(string_agg(DISTINCT stage,'','' ORDER BY stage),'''')) FROM lifecycle_event_rules WHERE live AND stage IS NOT NULL ON CONFLICT(key) DO UPDATE SET value=excluded.value;\n  RETURN jsonb_build_object'); EXECUTE d; END $$;
CREATE OR REPLACE FUNCTION public.lifecycle_rule_live_stamp() RETURNS trigger LANGUAGE plpgsql SET search_path='public' AS $$ BEGIN
IF NEW.live AND cardinality(public.lifecycle_zap_blockers(NEW.event))>0 THEN RAISE EXCEPTION 'waiting on Zapier off'; END IF;
IF NEW.live AND (TG_OP='INSERT' OR NOT OLD.live OR NEW.live_since IS NULL) THEN NEW.live_since:=now(); END IF;
IF NOT NEW.live THEN NEW.live_since:=NULL; END IF; RETURN NEW; END $$;