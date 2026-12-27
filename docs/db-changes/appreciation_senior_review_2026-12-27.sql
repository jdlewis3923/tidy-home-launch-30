-- Tidy Appreciation: senior 55+ eligibility control (owner-approved spec, Dec 27 2026).
-- Extends the existing member_appreciation record. No birthdate, ID image, ID number or document is ever stored.
-- Household rule (owner decision Dec 27 2026): the 55+ member lives at the serviced home; an authorized
-- caregiver may manage and pay. One Appreciation benefit per membership.

-- 1. States: attested (= self-attested), review_required, verified, not_eligible, revoked.
ALTER TABLE public.member_appreciation DROP CONSTRAINT IF EXISTS member_appreciation_status_check;
ALTER TABLE public.member_appreciation ADD CONSTRAINT member_appreciation_status_check
  CHECK (status IN ('attested','review_required','verified','not_eligible','revoked'));

-- 2. Claim and review details (threshold result only; never the evidence).
ALTER TABLE public.member_appreciation
  ADD COLUMN IF NOT EXISTS claim_channel text,
  ADD COLUMN IF NOT EXISTS claim_lang text,
  ADD COLUMN IF NOT EXISTS policy_version text,
  ADD COLUMN IF NOT EXISTS review_reason text,
  ADD COLUMN IF NOT EXISTS review_method text,
  ADD COLUMN IF NOT EXISTS threshold_met boolean,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE public.member_appreciation DROP CONSTRAINT IF EXISTS member_appreciation_review_method_check;
ALTER TABLE public.member_appreciation ADD CONSTRAINT member_appreciation_review_method_check
  CHECK (review_method IS NULL OR review_method IN ('video_review','owner_review','member_correction','other'));

-- 3. Audit trail of every claim and manual decision. Admin-only.
CREATE TABLE IF NOT EXISTS public.appreciation_audit (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL,
  action text NOT NULL,
  from_status text,
  to_status text,
  reason text,
  method text,
  actor uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.appreciation_audit ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "appreciation_audit admin read" ON public.appreciation_audit;
CREATE POLICY "appreciation_audit admin read" ON public.appreciation_audit FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
REVOKE ALL ON public.appreciation_audit FROM anon;

-- 4. Member claim: records channel, language and policy version. A revoked / not-eligible record can't be re-claimed by the member.
DROP FUNCTION IF EXISTS public.customer_attest_appreciation(text);
CREATE OR REPLACE FUNCTION public.customer_attest_appreciation(_category text, _channel text DEFAULT 'web', _lang text DEFAULT 'en')
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE uid uuid := auth.uid(); r public.member_appreciation; inserted boolean := false;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF _category NOT IN ('senior_55','veteran','active_duty') THEN RAISE EXCEPTION 'invalid_category'; END IF;
  INSERT INTO public.member_appreciation(user_id, category, claim_channel, claim_lang, policy_version)
  VALUES (uid, _category, left(coalesce(_channel,'web'),20), CASE WHEN _lang = 'es' THEN 'es' ELSE 'en' END, '2026-12-27')
  ON CONFLICT (user_id) DO NOTHING
  RETURNING true INTO inserted;
  SELECT * INTO r FROM public.member_appreciation WHERE user_id = uid;
  IF inserted THEN
    INSERT INTO public.appreciation_audit(user_id, action, to_status, reason, actor)
    VALUES (uid, 'claim', r.status, r.category || ' via ' || coalesce(r.claim_channel,'web'), uid);
  END IF;
  RETURN jsonb_build_object('status', r.status, 'category', r.category, 'already', NOT coalesce(inserted,false));
END $$;
REVOKE ALL ON FUNCTION public.customer_attest_appreciation(text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.customer_attest_appreciation(text, text, text) TO authenticated;

-- 5. Customer Care / owner decision. Only admins. Every change is audited.
DROP FUNCTION IF EXISTS public.admin_set_appreciation(uuid, text, text);
CREATE OR REPLACE FUNCTION public.admin_set_appreciation(_user uuid, _status text, _reason text DEFAULT NULL, _method text DEFAULT NULL)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE prev text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'admin_only'; END IF;
  IF _status NOT IN ('attested','review_required','verified','not_eligible','revoked') THEN RAISE EXCEPTION 'invalid_status'; END IF;
  IF _status IN ('verified','not_eligible') AND _method IS NULL THEN RAISE EXCEPTION 'method_required'; END IF;
  SELECT status INTO prev FROM public.member_appreciation WHERE user_id = _user;
  IF prev IS NULL THEN RAISE EXCEPTION 'no_claim'; END IF;
  UPDATE public.member_appreciation SET status = _status,
    review_reason = CASE WHEN _status = 'review_required' THEN _reason ELSE review_reason END,
    review_method = coalesce(_method, review_method),
    threshold_met = CASE WHEN _status = 'verified' THEN true WHEN _status = 'not_eligible' THEN false ELSE threshold_met END,
    reviewed_at = CASE WHEN _status IN ('verified','not_eligible','revoked') THEN now() ELSE reviewed_at END,
    verified_at = CASE WHEN _status = 'verified' THEN now() ELSE verified_at END,
    verified_by = CASE WHEN _status IN ('verified','not_eligible') THEN auth.uid() ELSE verified_by END,
    revoked_reason = CASE WHEN _status IN ('revoked','not_eligible') THEN _reason ELSE revoked_reason END,
    updated_at = now()
  WHERE user_id = _user;
  INSERT INTO public.appreciation_audit(user_id, action, from_status, to_status, reason, method, actor)
  VALUES (_user, 'decision', prev, _status, left(_reason, 300), _method, auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.admin_set_appreciation(uuid, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_appreciation(uuid, text, text, text) TO authenticated;

-- 6. Narrow switch for the revised senior wording (off until the owner approves).
INSERT INTO public.roadmap_initiatives(slug, name, launch_date, status, switch_key, switch_on, gate_description)
SELECT 'appreciation-senior-v2', 'Appreciation: senior 55+ eligibility wording', current_date, 'planned', 'appreciation_senior_v2', false,
       'Revised senior 55+ confirmation and status wording. Owner approves screenshots + tests first.'
WHERE NOT EXISTS (SELECT 1 FROM public.roadmap_initiatives WHERE switch_key = 'appreciation_senior_v2');

-- 7. Admin list for the existing Founding/Billing admin page (no evidence, no birthdates).
CREATE OR REPLACE FUNCTION public.admin_appreciation_list()
 RETURNS TABLE(user_id uuid, email text, category text, status text, attested_at timestamptz, claim_channel text,
               review_reason text, review_method text, reviewed_at timestamptz, starts text, stripe_applied_at timestamptz)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'admin_only'; END IF;
  RETURN QUERY SELECT m.user_id, u.email::text, m.category, m.status, m.attested_at, m.claim_channel,
    m.review_reason, m.review_method, m.reviewed_at, m.starts, m.stripe_applied_at
  FROM public.member_appreciation m LEFT JOIN auth.users u ON u.id = m.user_id
  ORDER BY (m.status = 'review_required') DESC, m.attested_at DESC;
END $$;
REVOKE ALL ON FUNCTION public.admin_appreciation_list() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_appreciation_list() TO authenticated;
