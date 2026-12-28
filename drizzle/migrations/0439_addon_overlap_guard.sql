-- One task, one charge (Whole-Home Standard, approved 28 Dec 2026).
-- The paid Full Deep Clean ('deep_clean') already includes inside oven, inside fridge,
-- slat-by-slat blinds, light fixtures, deep baseboards and walls & doors. Those add-ons can
-- never sit on the same visit as a Full Deep Clean, in either order, paid or gifted.
-- A Full Deep Clean can't go on the free Quarterly Deep-Clean Upgrade visit, and the same
-- add-on can't be on one visit twice unless it is sold per unit. Mirrors src/lib/addon-overlap.ts.
CREATE OR REPLACE FUNCTION public.addon_overlap_rule(_key text, _keys text[], _quarterly boolean DEFAULT false)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN _key IS NULL THEN NULL
    WHEN _key = ANY(_keys) AND NOT _key = ANY(ARRAY['pantry_closet','tile_grout_scrub','linen_bed_making','dishes_sink_load']) THEN 'addon_duplicate'
    WHEN _key = 'deep_clean' AND _quarterly THEN 'deep_clean_on_quarterly_visit'
    WHEN _key = 'deep_clean' AND _keys && ARRAY['inside_oven_clean','inside_fridge_clean','blinds_shutters','fans_fixtures','deep_baseboard_scrub','wall_door_spots'] THEN 'deep_clean_covers_selected_addon'
    WHEN _key = ANY(ARRAY['inside_oven_clean','inside_fridge_clean','blinds_shutters','fans_fixtures','deep_baseboard_scrub','wall_door_spots']) AND 'deep_clean' = ANY(_keys) THEN 'addon_included_in_deep_clean'
  END $$;

CREATE OR REPLACE FUNCTION public.addon_overlap_conflict(_key text, _visit uuid DEFAULT NULL, _user uuid DEFAULT NULL, _exclude uuid DEFAULT NULL)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v public.visits; uid uuid := _user; nextv uuid; keys text[] := '{}';
BEGIN
  IF _key IS NULL THEN RETURN NULL; END IF;
  IF _visit IS NOT NULL THEN SELECT * INTO v FROM public.visits WHERE id = _visit; END IF;
  IF v.id IS NOT NULL THEN
    SELECT coalesce(array_agg(a.addon_key), '{}') INTO keys FROM public.addon_attaches a
     WHERE a.visit_id = v.id AND a.status IN ('pending_visit','completed') AND a.id IS DISTINCT FROM _exclude;
    keys := keys || coalesce((SELECT array_agg(r.addon_key) FROM public.addon_requests r
     WHERE r.job_id = v.id::text AND r.status = 'approved' AND r.addon_key IS NOT NULL), '{}');
  ELSIF uid IS NOT NULL THEN
    -- No visit named: the add-on lands on the member's next cleaning visit.
    SELECT id INTO nextv FROM public.visits WHERE user_id = uid AND service::text = 'cleaning'
       AND status::text IN ('scheduled','on_the_way') ORDER BY visit_date, scheduled_start NULLS LAST LIMIT 1;
    SELECT coalesce(array_agg(a.addon_key), '{}') INTO keys FROM public.addon_attaches a
     WHERE a.user_id = uid AND a.status = 'pending_visit' AND a.id IS DISTINCT FROM _exclude
       AND ((a.visit_id IS NULL AND coalesce(a.service_type,'') = 'cleaning') OR a.visit_id = nextv);
  ELSE
    RETURN NULL;
  END IF;
  RETURN public.addon_overlap_rule(_key, keys, coalesce(v.visit_kind = 'quarterly_deep_clean', false));
END $$;
REVOKE ALL ON FUNCTION public.addon_overlap_conflict(text, uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.addon_overlap_conflict(text, uuid, uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.addon_overlap_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE c text;
BEGIN
  IF NEW.status NOT IN ('pending_visit','completed') THEN RETURN NEW; END IF;
  -- Completing or re-pricing an add-on that is already live is never blocked.
  IF TG_OP = 'UPDATE' AND OLD.status IN ('pending_visit','completed') AND OLD.visit_id IS NOT DISTINCT FROM NEW.visit_id AND OLD.addon_key = NEW.addon_key THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('addon_overlap:' || coalesce(NEW.visit_id::text, NEW.user_id::text)));
  c := public.addon_overlap_conflict(NEW.addon_key, NEW.visit_id, NEW.user_id, NEW.id);
  IF c IS NOT NULL THEN RAISE EXCEPTION '%', c USING ERRCODE = 'check_violation'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS addon_overlap_guard ON public.addon_attaches;
CREATE TRIGGER addon_overlap_guard BEFORE INSERT OR UPDATE OF status, visit_id, addon_key ON public.addon_attaches
  FOR EACH ROW EXECUTE FUNCTION public.addon_overlap_guard();

-- Self-test: every rule, plus one live trigger check on a real visit (fully rolled back).
DO $$
DECLARE vid uuid; uid uuid; r text := '';
BEGIN
  IF public.addon_overlap_rule('inside_oven_clean', ARRAY['deep_clean']) IS DISTINCT FROM 'addon_included_in_deep_clean'
  OR public.addon_overlap_rule('deep_clean', ARRAY['inside_fridge_clean']) IS DISTINCT FROM 'deep_clean_covers_selected_addon'
  OR public.addon_overlap_rule('deep_clean', ARRAY[]::text[], true) IS DISTINCT FROM 'deep_clean_on_quarterly_visit'
  OR public.addon_overlap_rule('inside_fridge_clean', ARRAY['inside_fridge_clean']) IS DISTINCT FROM 'addon_duplicate'
  OR public.addon_overlap_rule('tile_grout_scrub', ARRAY['tile_grout_scrub']) IS NOT NULL
  OR public.addon_overlap_rule('interior_windows', ARRAY['deep_clean']) IS NOT NULL
  OR public.addon_overlap_rule('inside_oven_clean', ARRAY[]::text[], true) IS NOT NULL
  OR public.addon_overlap_rule('deep_clean', ARRAY['interior_windows','inside_kitchen_cabinets']) IS NOT NULL THEN
    RAISE EXCEPTION 'addon_overlap rule selftest failed';
  END IF;
  SELECT id, user_id INTO vid, uid FROM public.visits WHERE service::text = 'cleaning' AND status::text = 'scheduled' AND user_id IS NOT NULL ORDER BY visit_date LIMIT 1;
  IF vid IS NULL THEN RAISE NOTICE 'addon_overlap live selftest skipped: no visit'; RETURN; END IF;
  BEGIN
    DELETE FROM public.addon_attaches WHERE visit_id = vid;
    INSERT INTO public.addon_attaches (user_id, visit_id, addon_key, addon_name, addon_price_cents, service_type, status, is_free, stripe_addon_price_id)
      VALUES (uid, vid, 'inside_fridge_clean', 'Inside Fridge', 3500, 'cleaning', 'pending_visit', false, 'selftest');
    BEGIN INSERT INTO public.addon_attaches (user_id, visit_id, addon_key, addon_name, addon_price_cents, service_type, status, is_free, stripe_addon_price_id)
      VALUES (uid, vid, 'inside_fridge_clean', 'Inside Fridge', 0, 'cleaning', 'pending_visit', true, 'selftest'); r := 'FAIL';
    EXCEPTION WHEN check_violation THEN r := 'ok'; END;
    IF public.addon_overlap_conflict('deep_clean', vid) IS DISTINCT FROM 'deep_clean_covers_selected_addon' THEN r := 'FAIL'; END IF;
    RAISE EXCEPTION 'selftest_rollback:%', r;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE 'selftest_rollback:%' THEN RAISE; END IF;
    IF SQLERRM LIKE '%FAIL%' THEN RAISE EXCEPTION 'addon_overlap live selftest failed'; END IF;
  END;
END $$;
