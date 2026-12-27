-- Tidy Appreciation final safeguards (owner-approved Dec 27 2026).
-- 1) A not-eligible / removed decision gives the member 7 days' notice before billing changes (end_due_at);
--    the daily member-ops tick then removes the 10% from the next invoice and records stripe_removed_at.
-- 2) An administrator can restore a benefit marked in error; it is audited and the 10% is re-applied by the tick.
-- 3) Reviews may open only for a fixed objective reason code (never appearance or demographics).
-- 4) Family members / caregivers managing a qualifying senior's membership confirm on their behalf (claim_channel 'web-family').

ALTER TABLE public.member_appreciation
  ADD COLUMN IF NOT EXISTS end_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS stripe_removed_at timestamptz;

DROP FUNCTION IF EXISTS public.admin_set_appreciation(uuid, text, text, text);
CREATE OR REPLACE FUNCTION public.admin_set_appreciation(_user uuid, _status text, _reason text DEFAULT NULL, _method text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE prev text; lang text; due timestamptz; code text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'admin_only'; END IF;
  IF _status NOT IN ('attested','review_required','verified','not_eligible','revoked') THEN RAISE EXCEPTION 'invalid_status'; END IF;
  SELECT status INTO prev FROM public.member_appreciation WHERE user_id = _user;
  IF prev IS NULL THEN RAISE EXCEPTION 'no_claim'; END IF;
  code := split_part(coalesce(_reason,''), ':', 1);
  IF _status = 'review_required' AND code NOT IN ('member_correction','conflicting_info','duplicate_claim','relationship_change','owner_audit') THEN
    RAISE EXCEPTION 'objective_reason_required';
  END IF;
  IF _status IN ('verified','not_eligible') AND _method IS NULL THEN RAISE EXCEPTION 'method_required'; END IF;
  IF prev IN ('not_eligible','revoked') AND _status IN ('attested','verified') AND coalesce(trim(_reason),'') = '' THEN RAISE EXCEPTION 'restore_reason_required'; END IF;
  lang := coalesce(public.user_lang(_user), 'en');
  due := CASE WHEN _status IN ('not_eligible','revoked') AND prev NOT IN ('not_eligible','revoked') THEN now() + interval '7 days' END;

  UPDATE public.member_appreciation SET status = _status,
    review_reason = CASE WHEN _status = 'review_required' THEN _reason ELSE review_reason END,
    review_method = coalesce(_method, review_method),
    threshold_met = CASE WHEN _status = 'verified' THEN true WHEN _status = 'not_eligible' THEN false ELSE threshold_met END,
    reviewed_at = CASE WHEN _status IN ('verified','not_eligible','revoked') OR (prev IN ('not_eligible','revoked') AND _status = 'attested') THEN now() ELSE reviewed_at END,
    verified_at = CASE WHEN _status = 'verified' THEN now() ELSE verified_at END,
    verified_by = CASE WHEN _status IN ('verified','not_eligible') THEN auth.uid() ELSE verified_by END,
    revoked_reason = CASE WHEN _status IN ('revoked','not_eligible') THEN _reason ELSE revoked_reason END,
    end_due_at = CASE WHEN _status IN ('not_eligible','revoked') THEN coalesce(due, end_due_at) ELSE NULL END,
    updated_at = now()
  WHERE user_id = _user;

  INSERT INTO public.appreciation_audit(user_id, action, from_status, to_status, reason, method, actor)
  VALUES (_user, CASE WHEN prev IN ('not_eligible','revoked') AND _status IN ('attested','verified') THEN 'restore' ELSE 'decision' END,
          prev, _status, left(_reason, 300), _method, auth.uid());

  -- Member notice (written first, emailed by member-ops-tick). Never mentions evidence or the reason.
  IF due IS NOT NULL THEN
    INSERT INTO public.member_notifications(user_id, kind, title, body, dedupe_key)
    VALUES (_user, 'appreciation_ending',
      CASE WHEN lang = 'es' THEN 'Tu beneficio Tidy Appreciation' ELSE 'Your Tidy Appreciation benefit' END,
      CASE WHEN lang = 'es'
        THEN 'No pudimos confirmar la elegibilidad para tu 10% de Tidy Appreciation. Tu precio no cambia hasta el ' || to_char(due AT TIME ZONE 'America/New_York','DD/MM/YYYY') || '; después, tus cobros mensuales vuelven al precio regular de tu plan. Los ahorros anteriores no se cobran de vuelta. Si crees que es un error, escríbenos en jointidy.co y Atención al Cliente lo revisará en privado.'
        ELSE 'We weren''t able to confirm eligibility for your 10% Tidy Appreciation benefit. Your price stays the same until ' || to_char(due AT TIME ZONE 'America/New_York','Mon DD, YYYY') || '; after that, your monthly charges return to your plan''s regular price. Past savings are never charged back. If you think this is a mistake, message us at jointidy.co and Customer Care will review it privately.' END,
      'appreciation_ending:' || _user || ':' || to_char(now(),'YYYYMMDDHH24MISS'));
  ELSIF prev IN ('not_eligible','revoked') AND _status IN ('attested','verified') THEN
    INSERT INTO public.member_notifications(user_id, kind, title, body, dedupe_key)
    VALUES (_user, 'appreciation_restored',
      CASE WHEN lang = 'es' THEN 'Tu 10% de Tidy Appreciation está de vuelta' ELSE 'Your Tidy Appreciation 10% is back' END,
      CASE WHEN lang = 'es' THEN 'Revisamos tu beneficio y lo restablecimos. Tu 10% vuelve a aplicarse a tus cobros mensuales.'
        ELSE 'We reviewed your benefit and restored it. Your 10% applies to your monthly charges again.' END,
      'appreciation_restored:' || _user || ':' || to_char(now(),'YYYYMMDDHH24MISS'));
  END IF;
  RETURN jsonb_build_object('status', _status, 'end_due_at', due);
END $$;
REVOKE ALL ON FUNCTION public.admin_set_appreciation(uuid, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_appreciation(uuid, text, text, text) TO authenticated;

-- Admin list gains the billing-change fields.
DROP FUNCTION IF EXISTS public.admin_appreciation_list();
CREATE OR REPLACE FUNCTION public.admin_appreciation_list()
 RETURNS TABLE(user_id uuid, email text, category text, status text, attested_at timestamptz, claim_channel text,
               review_reason text, review_method text, reviewed_at timestamptz, starts text, stripe_applied_at timestamptz,
               end_due_at timestamptz, stripe_removed_at timestamptz)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'admin_only'; END IF;
  RETURN QUERY SELECT m.user_id, u.email::text, m.category, m.status, m.attested_at, m.claim_channel,
    m.review_reason, m.review_method, m.reviewed_at, m.starts, m.stripe_applied_at, m.end_due_at, m.stripe_removed_at
  FROM public.member_appreciation m LEFT JOIN auth.users u ON u.id = m.user_id
  ORDER BY (m.status = 'review_required') DESC, m.attested_at DESC;
END $$;
REVOKE ALL ON FUNCTION public.admin_appreciation_list() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_appreciation_list() TO authenticated;
