CREATE TABLE public.service_scope_archive (LIKE public.service_scope INCLUDING DEFAULTS);
ALTER TABLE public.service_scope_archive ADD PRIMARY KEY (id);
ALTER TABLE public.service_scope_archive ADD COLUMN archived_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX service_scope_archive_version_idx ON public.service_scope_archive (service, scope_version);
GRANT SELECT ON public.service_scope_archive TO authenticated;
GRANT ALL ON public.service_scope_archive TO service_role;
ALTER TABLE public.service_scope_archive ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read archived scope" ON public.service_scope_archive FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
COMMENT ON TABLE public.service_scope_archive IS 'Superseded service_scope versions, kept as the record of what scope_acceptances agreed to. service_scope holds current rows only.';

CREATE OR REPLACE FUNCTION public.deep_clean_catalog_quote(_addon_key text, _size integer, _quarterly boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a public.addon_catalog; cents integer; minutes integer; label text; suffix text; sized boolean;
BEGIN
 SELECT * INTO a FROM public.addon_catalog WHERE addon_key=_addon_key AND is_active;
 IF NOT FOUND THEN RAISE EXCEPTION 'unknown_addon'; END IF;
 IF a.estate_bundle_only AND _size IN (4,5) THEN RAISE EXCEPTION 'estate_deep_clean_only'; END IF;
 sized := a.size_prices <> '{}'::jsonb;
 suffix := CASE _size WHEN 4 THEN 'estate' WHEN 5 THEN 'estate_plus' ELSE 'size'||_size END;
 IF _addon_key='deep_clean' THEN
  IF _quarterly THEN RAISE EXCEPTION 'quarterly_deep_clean_already_included'; END IF;
  IF _size NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'written_walkthrough_quote_required'; END IF;
  cents:=(a.size_prices->>_size::text)::integer; minutes:=(a.added_minutes->>_size::text)::integer;
  label:=CASE _size WHEN 4 THEN 'Estate' WHEN 5 THEN 'Estate Plus' ELSE 'Size '||_size END;
 ELSIF sized THEN
  -- Priced by the member's home size; Size 1 is the price already shown and keeps the base lookup key.
  IF _size IS NULL OR _size NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'written_walkthrough_quote_required'; END IF;
  cents:=(a.size_prices->>_size::text)::integer; minutes:=coalesce((a.added_minutes->>_size::text)::integer,20);
  label:=CASE _size WHEN 4 THEN 'Estate' WHEN 5 THEN 'Estate Plus' ELSE 'Size '||_size END;
 ELSE cents:=a.price_cents; minutes:=coalesce((a.added_minutes->>_size::text)::integer,20); END IF;
 IF cents IS NULL OR cents<=0 THEN RAISE EXCEPTION 'addon_price_unavailable'; END IF;
 RETURN jsonb_build_object('addon_key',a.addon_key,'price_cents',cents,'added_minutes',minutes,
 'pro_pay_cents',round(cents*a.pro_pay_pct/100)::integer,
 'lookup_key',CASE WHEN _addon_key='deep_clean' THEN 'addon_deep_clean_'||suffix
                   WHEN sized AND _size > 1 THEN a.lookup_key||'_'||suffix ELSE a.lookup_key END,
 'display_name',a.display_name||CASE WHEN label IS NOT NULL THEN ' ('||label||')' ELSE '' END,
 'gift_eligible',a.gift_eligible,'discount_eligible',a.discount_eligible);
END $function$;

CREATE OR REPLACE FUNCTION public.choose_free_addon(_entitlement uuid, _addon_key text, _visit uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ent public.addon_entitlements; a public.addon_catalog; v public.visits; first_id uuid; att uuid; pay int; sized_cents int;
BEGIN
  SELECT * INTO ent FROM public.addon_entitlements WHERE id = _entitlement FOR UPDATE;
  IF NOT FOUND OR ent.member_id <> auth.uid() THEN RAISE EXCEPTION 'not found'; END IF;
  IF ent.status <> 'available' THEN RAISE EXCEPTION 'already %', ent.status; END IF;
  SELECT * INTO a FROM public.addon_catalog WHERE addon_key = _addon_key;
  -- Eligibility is the owner's list (gift_eligible), not a price ceiling.
  IF NOT FOUND OR NOT a.is_active OR NOT coalesce(a.gift_eligible,false) OR coalesce(a.lookup_key,'') LIKE 'wash_%' THEN
    RAISE EXCEPTION 'That add-on cannot be chosen as a free add-on';
  END IF;
  SELECT * INTO v FROM public.visits WHERE id = _visit;
  IF NOT FOUND OR v.user_id <> auth.uid() OR v.status::text NOT IN ('scheduled','on_the_way') OR coalesce(v.visit_kind,'') = 'car_wash' THEN
    RAISE EXCEPTION 'Pick one of your upcoming visits';
  END IF;
  IF NOT (v.service::text = ANY (a.services) OR (v.service::text = 'detailing' AND 'detail' = ANY (a.services))) THEN RAISE EXCEPTION 'That add-on is not part of this visit''s service'; END IF;
  IF ent.type = 'bundle_monthly' AND to_char(v.visit_date, 'YYYY-MM') <> ent.period THEN
    RAISE EXCEPTION 'This month''s free add-on must go on a visit this month';
  END IF;
  IF ent.type = 'founding_first_visit' THEN
    SELECT id INTO first_id FROM public.visits
     WHERE user_id = auth.uid() AND status::text NOT IN ('canceled','skipped') AND coalesce(visit_kind,'') <> 'car_wash'
     ORDER BY visit_date, scheduled_start LIMIT 1;
    IF first_id IS DISTINCT FROM _visit THEN RAISE EXCEPTION 'The founding gift goes on your first visit'; END IF;
  END IF;
  -- The gift pays the Pro the full 40% of the member's own-size price.
  sized_cents := (a.size_prices->>(v.size_tier)::text)::int;
  pay := CASE WHEN sized_cents IS NOT NULL THEN round(sized_cents * a.pro_pay_pct / 100)::int
              ELSE coalesce(a.contractor_pay_cents, round(a.price_cents * 0.4)::int) END;

  INSERT INTO public.addon_attaches (user_id, visit_id, entitlement_id, addon_key, addon_name, addon_price_cents, service_type,
    status, is_free, free_period, contractor_pay_cents, stripe_addon_price_id)
  VALUES (auth.uid(), _visit, _entitlement, a.addon_key, a.display_name, 0, v.service::text,
    'pending_visit', true, ent.period, pay, a.lookup_key)
  RETURNING id INTO att;
  UPDATE public.visits SET contractor_pay_cents = coalesce(contractor_pay_cents, 0) + pay WHERE id = _visit;

  UPDATE public.addon_entitlements SET status = 'chosen', chosen_addon = a.addon_key, attached_visit_id = _visit,
    addon_attach_id = att, contractor_pay_cents = pay, chosen_at = now() WHERE id = _entitlement;
  INSERT INTO public.entitlement_events (entitlement_id, member_id, event, reason, detail)
  VALUES (_entitlement, auth.uid(), 'chosen', 'member choice', jsonb_build_object('addon', a.addon_key, 'visit', _visit, 'pay_cents', pay));
  RETURN jsonb_build_object('ok', true, 'addon', a.display_name, 'visit_date', v.visit_date);
END $function$;