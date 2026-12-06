CREATE TABLE public.pro_checklist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service text NOT NULL,
  section text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  title_en text NOT NULL,
  howto_en text NOT NULL DEFAULT '',
  title_es text NOT NULL,
  howto_es text NOT NULL DEFAULT '',
  photo_required boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pro_checklist_items_service_valid CHECK (service IN ('cleaning','cleaning_deep','lawn','car_wash','car_detail','arrive','finish') OR service LIKE 'addon:%'),
  CONSTRAINT pro_checklist_items_order_unique UNIQUE (service, section, sort_order)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pro_checklist_items TO authenticated;
GRANT ALL ON public.pro_checklist_items TO service_role;
ALTER TABLE public.pro_checklist_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage Pro checklist items"
ON public.pro_checklist_items FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.member_service_profile (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  service text NOT NULL CHECK (service IN ('cleaning','lawn','detailing')),
  profile_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  report_notes jsonb NOT NULL DEFAULT '[]'::jsonb,
  redo_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT member_service_profile_user_service_unique UNIQUE (user_id, service)
);
GRANT ALL ON public.member_service_profile TO service_role;
ALTER TABLE public.member_service_profile ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.jobber_visits
  ADD COLUMN shift_notes_text text,
  ADD COLUMN shift_notes_rendered_at timestamptz,
  ADD COLUMN shift_notes_refresh_requested_at timestamptz;

UPDATE public.jobber_visits
SET shift_notes_refresh_requested_at = now()
WHERE deleted_at IS NULL AND status <> 'complete' AND start_at >= now();

CREATE OR REPLACE FUNCTION public.request_shift_notes_refresh()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_visit text;
  v_changed boolean := true;
BEGIN
  IF TG_TABLE_NAME = 'profiles' THEN
    v_user := COALESCE(NEW.user_id, OLD.user_id);
    IF TG_OP = 'UPDATE' THEN
      v_changed := (NEW.first_name,NEW.last_name,NEW.address_line1,NEW.address_line2,NEW.city,NEW.zip,NEW.language,NEW.parking_notes,NEW.pets,NEW.special_instructions,NEW.gate_code_enc)
        IS DISTINCT FROM (OLD.first_name,OLD.last_name,OLD.address_line1,OLD.address_line2,OLD.city,OLD.zip,OLD.language,OLD.parking_notes,OLD.pets,OLD.special_instructions,OLD.gate_code_enc);
    END IF;
  ELSIF TG_TABLE_NAME = 'home_notes' THEN
    v_user := COALESCE(NEW.user_id, OLD.user_id);
  ELSIF TG_TABLE_NAME = 'subscriptions' THEN
    v_user := COALESCE(NEW.user_id, OLD.user_id);
    IF TG_OP = 'UPDATE' THEN
      v_changed := (NEW.plan_lines,NEW.services,NEW.sizes_json,NEW.cadence,NEW.car_wash_key,NEW.lawn_measured_sqft,NEW.has_water_spigot,NEW.has_electrical_outlet,NEW.status)
        IS DISTINCT FROM (OLD.plan_lines,OLD.services,OLD.sizes_json,OLD.cadence,OLD.car_wash_key,OLD.lawn_measured_sqft,OLD.has_water_spigot,OLD.has_electrical_outlet,OLD.status);
    END IF;
  ELSIF TG_TABLE_NAME = 'car_wash_profiles' THEN
    SELECT user_id INTO v_user FROM public.subscriptions WHERE id = COALESCE(NEW.subscription_id, OLD.subscription_id);
  ELSIF TG_TABLE_NAME = 'addon_attaches' THEN
    v_user := COALESCE(NEW.user_id, OLD.user_id);
    v_visit := COALESCE(NEW.jobber_visit_id, OLD.jobber_visit_id);
    IF TG_OP = 'UPDATE' THEN
      v_changed := (NEW.jobber_visit_id,NEW.addon_key,NEW.addon_name,NEW.is_free,NEW.status,NEW.removed_at)
        IS DISTINCT FROM (OLD.jobber_visit_id,OLD.addon_key,OLD.addon_name,OLD.is_free,OLD.status,OLD.removed_at);
    END IF;
  ELSIF TG_TABLE_NAME = 'redo_requests' THEN
    v_user := COALESCE(NEW.user_id, OLD.user_id);
  END IF;
  IF NOT v_changed THEN RETURN COALESCE(NEW, OLD); END IF;
  IF v_visit IS NOT NULL THEN
    UPDATE public.jobber_visits SET shift_notes_refresh_requested_at = now()
    WHERE jobber_visit_id = v_visit AND deleted_at IS NULL AND status <> 'complete';
  ELSIF v_user IS NOT NULL THEN
    UPDATE public.jobber_visits SET shift_notes_refresh_requested_at = now()
    WHERE user_id = v_user AND deleted_at IS NULL AND status <> 'complete' AND start_at >= now() - interval '1 day';
  END IF;
  PERFORM public.call_edge_function('jobber-sync', jsonb_build_object('action','refresh_notes','user_id',v_user,'jobber_visit_id',v_visit));
  RETURN COALESCE(NEW, OLD);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.request_shift_notes_refresh() FROM public, anon;

CREATE TRIGGER profiles_shift_notes_refresh AFTER INSERT OR UPDATE OF first_name,last_name,address_line1,address_line2,city,zip,language,parking_notes,pets,special_instructions,gate_code_enc ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.request_shift_notes_refresh();
CREATE TRIGGER home_notes_shift_notes_refresh AFTER INSERT OR UPDATE OF body,profile ON public.home_notes FOR EACH ROW EXECUTE FUNCTION public.request_shift_notes_refresh();
CREATE TRIGGER subscriptions_shift_notes_refresh AFTER INSERT OR UPDATE OF plan_lines,services,sizes_json,cadence,car_wash_key,lawn_measured_sqft,has_water_spigot,has_electrical_outlet,status ON public.subscriptions FOR EACH ROW EXECUTE FUNCTION public.request_shift_notes_refresh();
CREATE TRIGGER car_profiles_shift_notes_refresh AFTER INSERT OR UPDATE ON public.car_wash_profiles FOR EACH ROW EXECUTE FUNCTION public.request_shift_notes_refresh();
CREATE TRIGGER addons_shift_notes_refresh AFTER INSERT OR UPDATE OF jobber_visit_id,addon_key,addon_name,is_free,status,removed_at ON public.addon_attaches FOR EACH ROW EXECUTE FUNCTION public.request_shift_notes_refresh();
CREATE TRIGGER redos_shift_notes_refresh AFTER INSERT OR UPDATE OF note,missed_items,status,resolved_at ON public.redo_requests FOR EACH ROW EXECUTE FUNCTION public.request_shift_notes_refresh();

CREATE OR REPLACE FUNCTION public.request_checklist_shift_refresh()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.jobber_visits SET shift_notes_refresh_requested_at = now()
  WHERE deleted_at IS NULL AND status <> 'complete' AND start_at >= now() - interval '1 day';
  PERFORM public.call_edge_function('jobber-sync', jsonb_build_object('action','refresh_notes'));
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.request_checklist_shift_refresh() FROM public, anon;
CREATE TRIGGER checklist_shift_notes_refresh AFTER INSERT OR UPDATE OR DELETE ON public.pro_checklist_items FOR EACH STATEMENT EXECUTE FUNCTION public.request_checklist_shift_refresh();