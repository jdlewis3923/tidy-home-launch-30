GRANT EXECUTE ON FUNCTION public.booking_days(text, text[]) TO service_role;

CREATE OR REPLACE FUNCTION public.member_guide_accepted(_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT EXISTS(SELECT 1 FROM public.member_guide_acceptances WHERE user_id=_user AND version='2026-12-21') $function$;

CREATE OR REPLACE FUNCTION public.admin_release_first_charge(_subscription uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s public.subscriptions%ROWTYPE;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO s FROM public.subscriptions WHERE id = _subscription FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'not_found'); END IF;
  IF NOT s.first_charge_deferred OR s.first_charge_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'nothing_to_release');
  END IF;
  IF s.first_charge_hold IS NULL OR s.first_charge_hold = 'released' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_on_hold');
  END IF;
  UPDATE public.subscriptions SET first_charge_hold = 'released' WHERE id = _subscription;
  INSERT INTO public.admin_workday_events(event_type, actor_type, actor_user_id, title, detail, action_url, metadata)
  VALUES ('first_charge_released', 'admin', auth.uid(), 'First charge released', 'Held for ' || s.first_charge_hold || '. The charge runs on the next hourly check.', '/admin/reservations', jsonb_build_object('subscription_id', _subscription, 'held_for', s.first_charge_hold));
  RETURN jsonb_build_object('ok', true, 'held_for', s.first_charge_hold);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_release_first_charge(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_release_first_charge(uuid) TO authenticated, service_role;