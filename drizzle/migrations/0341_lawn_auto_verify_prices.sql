CREATE OR REPLACE FUNCTION public.lawn_auto_verify(_reservation uuid, _sqft integer, _source text, _confidence numeric, _evidence jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE r public.reservations; est text; sel text; fin text; review boolean; reason text; cad text; rc int;
BEGIN
  IF NOT (public.is_service_caller() OR public.has_role(auth.uid(), 'admin')) THEN RAISE EXCEPTION 'service only' USING ERRCODE = '42501'; END IF;
  IF _source NOT IN ('parcel','zip_median') THEN RAISE EXCEPTION 'bad source'; END IF;
  SELECT * INTO r FROM public.reservations WHERE id = _reservation FOR UPDATE;
  IF r.id IS NULL OR NOT ('lawn' = ANY(r.services)) THEN RETURN jsonb_build_object('skipped','not_lawn'); END IF;
  IF r.status NOT IN ('reserved','invited') THEN RETURN jsonb_build_object('skipped','status_'||r.status); END IF;
  IF r.lawn_verified_at IS NOT NULL AND coalesce(r.lawn_measure_source,'admin') = 'admin' THEN RETURN jsonb_build_object('skipped','admin_measured'); END IF;
  est := public.lawn_size_from_sqft(greatest(_sqft,1));
  sel := r.lawn_selected_size;
  IF sel IS NULL OR sel = 'custom' THEN sel := CASE WHEN est = 'custom' THEN '3' ELSE est END; END IF;
  fin := sel; review := _confidence < 0.8; reason := CASE WHEN _confidence < 0.8 THEN 'low_confidence' END;
  IF est = 'custom' OR est::int > sel::int THEN review := true; reason := coalesce(reason,'estimate_larger');
  ELSIF est::int < sel::int AND _confidence >= 0.8 THEN fin := est; END IF;
  SELECT coalesce(x->>'cadence','monthly') INTO cad FROM jsonb_array_elements(r.lines) x WHERE x->>'service'='lawn' LIMIT 1;
  cad := coalesce(cad,'monthly'); rc := coalesce(r.rate_card_version, public.current_rate_card_version());
  UPDATE public.reservations SET
    lawn_measured_sqft = _sqft, lawn_verified_size = fin, lawn_verified_at = now(), lawn_verified_by = NULL,
    lawn_selected_size = coalesce(r.lawn_selected_size, sel),
    lawn_size_variance = fin::int - sel::int, lawn_size_confirmation = 'not_needed', lawn_confirm_token = NULL,
    lawn_old_monthly_cents = public.lawn_line_cents(sel, cad, rc), lawn_new_monthly_cents = public.lawn_line_cents(fin, cad, rc),
    lawn_measure_source = _source, lawn_measure_confidence = _confidence,
    lawn_measure_evidence = coalesce(_evidence,'{}'::jsonb) || jsonb_build_object('estimated_size', est, 'review_reason', reason),
    lawn_measure_review = review, lawn_measure_reviewed_at = NULL
  WHERE id = r.id;
  IF fin::int < sel::int THEN PERFORM public.lawn_apply_size(r.id); END IF;
  RETURN jsonb_build_object('reservation_id', r.id, 'estimated_size', est, 'verified_size', fin, 'review', review, 'reason', reason);
END $$;
REVOKE EXECUTE ON FUNCTION public.lawn_auto_verify(uuid,integer,text,numeric,jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lawn_auto_verify(uuid,integer,text,numeric,jsonb) TO service_role;