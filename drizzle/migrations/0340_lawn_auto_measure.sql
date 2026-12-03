ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS lawn_measure_source text,
  ADD COLUMN IF NOT EXISTS lawn_measure_confidence numeric(3,2),
  ADD COLUMN IF NOT EXISTS lawn_measure_evidence jsonb,
  ADD COLUMN IF NOT EXISTS lawn_measure_review boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS lawn_measure_reviewed_at timestamptz;

-- Auto-verification never blocks payment and never raises the customer's chosen size.
CREATE OR REPLACE FUNCTION public.lawn_auto_verify(_reservation uuid, _sqft integer, _source text, _confidence numeric, _evidence jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.reservations; est text; sel text; fin text; review boolean; reason text;
BEGIN
  IF NOT (public.is_service_caller() OR public.has_role(auth.uid(), 'admin')) THEN RAISE EXCEPTION 'service only' USING ERRCODE = '42501'; END IF;
  IF _source NOT IN ('parcel','zip_median') THEN RAISE EXCEPTION 'bad source'; END IF;
  SELECT * INTO r FROM public.reservations WHERE id = _reservation FOR UPDATE;
  IF r.id IS NULL OR NOT ('lawn' = ANY(r.services)) THEN RETURN jsonb_build_object('skipped','not_lawn'); END IF;
  IF r.status NOT IN ('reserved','invited') THEN RETURN jsonb_build_object('skipped','status_'||r.status); END IF;
  -- Never overwrite an admin measurement.
  IF r.lawn_verified_at IS NOT NULL AND coalesce(r.lawn_measure_source,'admin') = 'admin' THEN RETURN jsonb_build_object('skipped','admin_measured'); END IF;
  est := public.lawn_size_from_sqft(greatest(_sqft,1));
  sel := r.lawn_selected_size;
  IF sel IS NULL OR sel = 'custom' THEN sel := CASE WHEN est = 'custom' THEN '3' ELSE est END; END IF;
  fin := sel; review := _confidence < 0.8; reason := CASE WHEN _confidence < 0.8 THEN 'low_confidence' END;
  IF est = 'custom' OR est::int > sel::int THEN review := true; reason := coalesce(reason,'estimate_larger'); -- keep customer's size; owner decides
  ELSIF est::int < sel::int AND _confidence >= 0.8 THEN fin := est; END IF;
  UPDATE public.reservations SET
    lawn_measured_sqft = _sqft, lawn_verified_size = fin, lawn_verified_at = now(), lawn_verified_by = NULL,
    lawn_selected_size = coalesce(r.lawn_selected_size, sel),
    lawn_size_variance = fin::int - sel::int, lawn_size_confirmation = 'not_needed', lawn_confirm_token = NULL,
    lawn_measure_source = _source, lawn_measure_confidence = _confidence,
    lawn_measure_evidence = coalesce(_evidence,'{}'::jsonb) || jsonb_build_object('estimated_size', est, 'review_reason', reason),
    lawn_measure_review = review, lawn_measure_reviewed_at = NULL
  WHERE id = r.id;
  IF fin::int < sel::int THEN PERFORM public.lawn_apply_size(r.id); END IF;
  RETURN jsonb_build_object('reservation_id', r.id, 'estimated_size', est, 'verified_size', fin, 'review', review, 'reason', reason);
END $$;
REVOKE EXECUTE ON FUNCTION public.lawn_auto_verify(uuid,integer,text,numeric,jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lawn_auto_verify(uuid,integer,text,numeric,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_lawn_measure_approve(_reservation uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'admin only' USING ERRCODE = '42501'; END IF;
  UPDATE public.reservations SET lawn_measure_review = false, lawn_measure_reviewed_at = now() WHERE id = _reservation;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_lawn_measure_approve(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_lawn_measure_approve(uuid) TO authenticated, service_role;

-- Admin corrections stay admin-sourced.
CREATE OR REPLACE FUNCTION public.lawn_measure_mark_admin() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.lawn_verified_by IS NOT NULL AND NEW.lawn_verified_at IS DISTINCT FROM OLD.lawn_verified_at THEN
    NEW.lawn_measure_source := 'admin'; NEW.lawn_measure_confidence := 1; NEW.lawn_measure_review := false; NEW.lawn_measure_reviewed_at := now();
  END IF; RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lawn_measure_mark_admin ON public.reservations;
CREATE TRIGGER lawn_measure_mark_admin BEFORE UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.lawn_measure_mark_admin();

CREATE OR REPLACE FUNCTION public.lawn_auto_measure_dispatch() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF 'lawn' = ANY(NEW.services) AND NEW.status IN ('reserved','invited')
     AND (TG_OP = 'INSERT' OR NEW.street IS DISTINCT FROM OLD.street OR NEW.zip IS DISTINCT FROM OLD.zip OR NOT ('lawn' = ANY(OLD.services)))
     AND coalesce(NEW.lawn_measure_source,'') <> 'admin' THEN
    PERFORM public.call_edge_function('lawn-auto-measure', jsonb_build_object('reservation_id', NEW.id));
  END IF; RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS lawn_auto_measure_dispatch ON public.reservations;
CREATE TRIGGER lawn_auto_measure_dispatch AFTER INSERT OR UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.lawn_auto_measure_dispatch();