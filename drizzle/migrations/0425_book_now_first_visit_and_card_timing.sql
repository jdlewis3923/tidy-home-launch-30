ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS first_visit_on date;
COMMENT ON COLUMN public.reservations.first_visit_on IS 'First-visit date confirmed by an admin; the checkout link is sent 48 hours before it.';

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS first_charge_deferred boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS card_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS first_charge_at timestamptz,
  ADD COLUMN IF NOT EXISTS first_charge_hold text;
COMMENT ON COLUMN public.subscriptions.first_charge_deferred IS 'Book-now memberships: card saved at confirm, first charge only after the first completed visit.';

CREATE TABLE IF NOT EXISTS public.reservation_visit_sends (
  reservation_id uuid NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('invite','reminder','alert')),
  first_visit_on date NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  state text NOT NULL DEFAULT 'claimed',
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (reservation_id, kind, first_visit_on)
);
GRANT SELECT ON public.reservation_visit_sends TO authenticated;
GRANT ALL ON public.reservation_visit_sends TO service_role;
ALTER TABLE public.reservation_visit_sends ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins read visit sends" ON public.reservation_visit_sends;
CREATE POLICY "admins read visit sends" ON public.reservation_visit_sends FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.booking_days(_zip text, _services text[])
RETURNS int[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  WITH svc AS (SELECT DISTINCT unnest(coalesce(_services, '{}'::text[])) AS s),
  per AS (
    SELECT svc.s,
      CASE WHEN svc.s = 'detailing' AND NOT EXISTS (
             SELECT 1 FROM public.service_days d WHERE d.service::text = 'detailing' AND d.zip = _zip AND d.active AND (d.close_effective IS NULL OR d.close_effective > current_date))
           THEN ARRAY[6]
           ELSE (SELECT array_agg(d.weekday::int) FROM public.service_days d
                  WHERE d.service::text = svc.s AND d.zip = _zip AND d.active AND (d.close_effective IS NULL OR d.close_effective > current_date)
                    AND (svc.s <> 'detailing' OR d.weekday = 6))
      END AS days
    FROM svc)
  SELECT CASE
    WHEN _zip IS NULL OR _zip !~ '^[0-9]{5}$' OR NOT EXISTS (SELECT 1 FROM per) OR EXISTS (SELECT 1 FROM per WHERE days IS NULL) THEN '{}'::int[]
    ELSE coalesce((SELECT array_agg(w ORDER BY w) FROM generate_series(1, 6) w WHERE NOT EXISTS (SELECT 1 FROM per WHERE NOT (w = ANY (days)))), '{}'::int[])
  END;
$fn$;
REVOKE ALL ON FUNCTION public.booking_days(text, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.booking_days(text, text[]) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.visits_card_confirmed_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF NEW.assigned_pro_id IS NULL OR NEW.subscription_id IS NULL OR coalesce(NEW.is_sample, false) THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.assigned_pro_id IS NOT DISTINCT FROM OLD.assigned_pro_id THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.id = NEW.subscription_id AND s.first_charge_deferred AND s.card_confirmed_at IS NULL) THEN
    RAISE EXCEPTION 'card_not_confirmed' USING HINT = 'A visit cannot be assigned to a Pro until the member confirms a card.';
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.visits_card_confirmed_guard() FROM PUBLIC;
DROP TRIGGER IF EXISTS zzzzzz_visits_card_confirmed ON public.visits;
CREATE TRIGGER zzzzzz_visits_card_confirmed BEFORE INSERT OR UPDATE ON public.visits FOR EACH ROW EXECUTE FUNCTION public.visits_card_confirmed_guard();