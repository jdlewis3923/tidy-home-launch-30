-- Tidy Appreciation Benefits (owner decision 2026-12-27).
-- 10% off recurring memberships for seniors 55+, U.S. veterans and active-duty military.
-- One per member. Self-attestation; Customer Care verifies only when reasonably necessary.
-- No documents are stored: only the category, dates and who confirmed.
-- Everything customer-facing stays hidden and nothing is billed until the owner turns on
-- the roadmap switch appreciation_benefits (isolated agent-test accounts always run it in Stripe TEST mode).

CREATE TABLE IF NOT EXISTS public.member_appreciation (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('senior_55','veteran','active_duty')),
  status text NOT NULL DEFAULT 'attested' CHECK (status IN ('attested','verified','revoked')),
  attested_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  verified_by uuid,
  revoked_reason text,
  starts text CHECK (starts IN ('month_1','month_2')),
  stripe_applied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.member_appreciation ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "member_appreciation own read" ON public.member_appreciation;
CREATE POLICY "member_appreciation own read" ON public.member_appreciation FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));
DROP POLICY IF EXISTS "member_appreciation admin write" ON public.member_appreciation;
CREATE POLICY "member_appreciation admin write" ON public.member_appreciation FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));
GRANT SELECT ON public.member_appreciation TO authenticated;

ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS appreciation_category text
  CHECK (appreciation_category IS NULL OR appreciation_category IN ('senior_55','veteran','active_duty'));

-- The member confirms eligibility. One record per member; a revoked record cannot be re-attested by the member.
CREATE OR REPLACE FUNCTION public.customer_attest_appreciation(_category text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE uid uuid := auth.uid(); r public.member_appreciation;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF _category NOT IN ('senior_55','veteran','active_duty') THEN RAISE EXCEPTION 'invalid_category'; END IF;
  INSERT INTO public.member_appreciation(user_id, category) VALUES (uid, _category)
  ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO r FROM public.member_appreciation WHERE user_id = uid;
  RETURN jsonb_build_object('status', r.status, 'category', r.category, 'already', r.attested_at < now() - interval '2 seconds');
END $$;
REVOKE ALL ON FUNCTION public.customer_attest_appreciation(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.customer_attest_appreciation(text) TO authenticated;

-- Customer Care: verify or revoke.
CREATE OR REPLACE FUNCTION public.admin_set_appreciation(_user uuid, _status text, _reason text DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'admin_only'; END IF;
  IF _status NOT IN ('attested','verified','revoked') THEN RAISE EXCEPTION 'invalid_status'; END IF;
  UPDATE public.member_appreciation SET status = _status,
    verified_at = CASE WHEN _status = 'verified' THEN now() ELSE verified_at END,
    verified_by = CASE WHEN _status = 'verified' THEN auth.uid() ELSE verified_by END,
    revoked_reason = CASE WHEN _status = 'revoked' THEN _reason ELSE revoked_reason END,
    updated_at = now()
  WHERE user_id = _user;
END $$;
REVOKE ALL ON FUNCTION public.admin_set_appreciation(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_appreciation(uuid, text, text) TO authenticated;

-- Owner switch (existing roadmap system): off. The site hides every appreciation element and checkout bills
-- no appreciation discount until the owner launches it ("Launch now"). Far-future date so nothing auto-launches.
INSERT INTO public.roadmap_initiatives(slug, name, launch_date, status, switch_key, switch_on, gate_description)
VALUES ('appreciation-benefits', 'Tidy Appreciation Benefits (10% seniors 55+, veterans, active-duty)', DATE '2099-12-31', 'building',
        'appreciation_benefits', false, 'Owner approves Stripe TEST results for every billing scenario before launch.')
ON CONFLICT (slug) DO NOTHING;
