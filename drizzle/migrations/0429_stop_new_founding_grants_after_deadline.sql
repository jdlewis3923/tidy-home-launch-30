CREATE OR REPLACE FUNCTION public.founding_open(p_at timestamptz DEFAULT now()) RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public' AS $$ SELECT p_at < (timestamp '2027-01-11 00:00:00' AT TIME ZONE 'America/New_York') $$;

CREATE OR REPLACE FUNCTION public.assign_founding_reservation_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_key text; v_zip text; g public.founding_grants; v_next int;
BEGIN
 NEW.rate_card_version:=public.current_rate_card_version(); NEW.founding:=false; NEW.founding_number:=NULL; NEW.founding_zip:=NULL; NEW.founding_date:=NULL;
 IF coalesce(NEW.is_test_row,false) OR NEW.status='canceled' OR coalesce(cardinality(NEW.waitlist_services),0)>0 THEN RETURN NEW; END IF;
 v_zip:=left(trim(NEW.zip),5); IF v_zip NOT IN ('33156','33183','33186') THEN RETURN NEW; END IF;
 v_key:=public.founding_address_key(NEW.street,NEW.zip); PERFORM pg_advisory_xact_lock(hashtext('founding_zip:'||v_zip));
 SELECT * INTO g FROM public.founding_grants WHERE address_key=v_key;
 IF FOUND THEN IF g.status='active' THEN NEW.founding:=true; NEW.founding_number:=g.founding_number; NEW.founding_zip:=g.founding_zip; NEW.founding_date:=g.granted_at; NEW.rate_card_version:=g.rate_card_version; END IF; RETURN NEW; END IF;
 IF NOT public.founding_open(now()) THEN RETURN NEW; END IF;
 SELECT coalesce(max(founding_number),0)+1 INTO v_next FROM public.founding_grants WHERE founding_zip=v_zip; IF v_next>25 THEN RETURN NEW; END IF;
 INSERT INTO public.founding_grants(founding_zip,founding_number,address_key,reservation_id,email,rate_card_version) VALUES(v_zip,v_next,v_key,NEW.id,lower(NEW.email),NEW.rate_card_version) RETURNING * INTO g;
 INSERT INTO public.founding_audit(grant_id,event,reason,detail) VALUES(g.id,'granted','reservation',jsonb_build_object('zip',v_zip,'number',v_next,'reservation_id',NEW.id)); NEW.founding:=true; NEW.founding_number:=g.founding_number; NEW.founding_zip:=g.founding_zip; NEW.founding_date:=g.granted_at; RETURN NEW;
END $function$;