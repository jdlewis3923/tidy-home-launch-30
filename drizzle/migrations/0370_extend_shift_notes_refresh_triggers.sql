CREATE OR REPLACE FUNCTION public.request_shift_notes_refresh()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_visit text;
  v_pro bigint;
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
  ELSIF TG_TABLE_NAME IN ('reservations','support_requests') THEN
    v_user := COALESCE(NEW.user_id, OLD.user_id);
  ELSIF TG_TABLE_NAME = 'pro_pay_profiles' THEN
    v_pro := COALESCE(NEW.connecteam_user_id, OLD.connecteam_user_id);
  ELSIF TG_TABLE_NAME = 'jobber_visits' THEN
    v_visit := COALESCE(NEW.jobber_visit_id, OLD.jobber_visit_id);
  END IF;
  IF NOT v_changed THEN RETURN COALESCE(NEW, OLD); END IF;
  IF v_visit IS NOT NULL THEN
    UPDATE public.jobber_visits SET shift_notes_refresh_requested_at = now()
    WHERE jobber_visit_id = v_visit AND deleted_at IS NULL AND status <> 'complete';
  ELSIF v_pro IS NOT NULL THEN
    UPDATE public.jobber_visits SET shift_notes_refresh_requested_at = now()
    WHERE connecteam_user_id = v_pro AND deleted_at IS NULL AND status <> 'complete' AND start_at >= now() - interval '1 day';
  ELSIF v_user IS NOT NULL THEN
    UPDATE public.jobber_visits SET shift_notes_refresh_requested_at = now()
    WHERE user_id = v_user AND deleted_at IS NULL AND status <> 'complete' AND start_at >= now() - interval '1 day';
  END IF;
  PERFORM public.call_edge_function('jobber-sync', jsonb_build_object('action','refresh_notes','user_id',v_user,'jobber_visit_id',v_visit,'connecteam_user_id',v_pro));
  RETURN COALESCE(NEW, OLD);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.request_shift_notes_refresh() FROM public, anon;

CREATE TRIGGER reservations_shift_notes_refresh AFTER INSERT OR UPDATE OF cleaning_bathrooms,cleaning_verified_bathrooms ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.request_shift_notes_refresh();
CREATE TRIGGER support_requests_shift_notes_refresh AFTER INSERT OR UPDATE OF type,payload,status ON public.support_requests FOR EACH ROW EXECUTE FUNCTION public.request_shift_notes_refresh();
CREATE TRIGGER pro_language_shift_notes_refresh AFTER INSERT OR UPDATE OF language,connecteam_user_id ON public.pro_pay_profiles FOR EACH ROW EXECUTE FUNCTION public.request_shift_notes_refresh();
CREATE TRIGGER assignment_shift_notes_refresh AFTER UPDATE OF connecteam_user_id ON public.jobber_visits FOR EACH ROW WHEN (OLD.connecteam_user_id IS DISTINCT FROM NEW.connecteam_user_id) EXECUTE FUNCTION public.request_shift_notes_refresh();