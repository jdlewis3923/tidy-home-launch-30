ALTER TABLE public.lifecycle_event_rules
  ADD COLUMN IF NOT EXISTS go_live boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS live_since timestamptz,
  ADD COLUMN IF NOT EXISTS hold_reason text;
ALTER TABLE public.zap_cutover ADD COLUMN IF NOT EXISTS events text[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.lifecycle_rule_live_stamp() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.live AND (TG_OP='INSERT' OR NOT OLD.live OR NEW.live_since IS NULL) THEN NEW.live_since := now(); END IF;
  IF NOT NEW.live THEN NEW.live_since := NULL; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lifecycle_rule_live_stamp ON public.lifecycle_event_rules;
CREATE TRIGGER lifecycle_rule_live_stamp BEFORE INSERT OR UPDATE OF live ON public.lifecycle_event_rules
  FOR EACH ROW EXECUTE FUNCTION public.lifecycle_rule_live_stamp();

-- Names of the Zaps still recorded ON that send the same message as this event.
CREATE OR REPLACE FUNCTION public.lifecycle_zap_blockers(_event text) RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(array_agg(name ORDER BY name), '{}') FROM public.zap_cutover WHERE zap_state='ON' AND _event = ANY(events);
$$;

-- One door for go-live: a rule sends only when it is meant to (go_live) and no matching Zap is still ON.
CREATE OR REPLACE FUNCTION public.lifecycle_apply_go_live() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r record; b text[]; live_n int:=0; wait_n int:=0;
BEGIN
  IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
  FOR r IN SELECT * FROM public.lifecycle_event_rules LOOP
    b := public.lifecycle_zap_blockers(r.event);
    IF r.go_live AND cardinality(b)=0 THEN
      UPDATE public.lifecycle_event_rules SET live=true, hold_reason=NULL WHERE event=r.event AND (NOT live OR hold_reason IS NOT NULL);
      live_n := live_n+1;
    ELSIF r.go_live THEN
      UPDATE public.lifecycle_event_rules SET live=false, hold_reason='waiting on Zapier off: '||array_to_string(b,'; ') WHERE event=r.event;
      wait_n := wait_n+1;
    ELSE
      UPDATE public.lifecycle_event_rules SET live=false WHERE event=r.event AND live;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('live',live_n,'waiting',wait_n);
END $$;
REVOKE ALL ON FUNCTION public.lifecycle_apply_go_live() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lifecycle_apply_go_live() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.lifecycle_zap_blockers(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lifecycle_zap_blockers(text) TO authenticated, service_role;

-- The owner confirms a Zap is switched off in Zapier; the messages it was holding go live from this moment.
CREATE OR REPLACE FUNCTION public.admin_zap_confirm_off(_zap_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE z public.zap_cutover; res jsonb;
BEGIN
  IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
  UPDATE public.zap_cutover SET zap_state='OFF', status='zap_off', cutover_date=(now() AT TIME ZONE 'America/New_York')::date, updated_at=now()
   WHERE zap_id=_zap_id RETURNING * INTO z;
  IF z.zap_id IS NULL THEN RAISE EXCEPTION 'unknown zap'; END IF;
  res := public.lifecycle_apply_go_live();
  RETURN res || jsonb_build_object('zap', z.name, 'events', to_jsonb(z.events));
END $$;
REVOKE ALL ON FUNCTION public.admin_zap_confirm_off(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_zap_confirm_off(text) TO authenticated, service_role;

-- Meta lead forms.
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS external_lead_id text,
  ADD COLUMN IF NOT EXISTS lang text,
  ADD COLUMN IF NOT EXISTS details jsonb;
CREATE UNIQUE INDEX IF NOT EXISTS leads_external_lead_id_key ON public.leads (external_lead_id) WHERE external_lead_id IS NOT NULL;

-- A Meta lead creates a contact but never starts a message sequence.
DROP TRIGGER IF EXISTS lifecycle_capture_leads ON public.leads;
CREATE TRIGGER lifecycle_capture_leads AFTER INSERT ON public.leads FOR EACH ROW
  WHEN (NEW.source IS DISTINCT FROM 'meta_lead_form') EXECUTE FUNCTION public.lifecycle_capture_trigger();