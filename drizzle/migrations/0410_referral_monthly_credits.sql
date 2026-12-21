ALTER TABLE public.member_credits DROP CONSTRAINT member_credits_kind_check;
ALTER TABLE public.member_credits ADD CONSTRAINT member_credits_kind_check
  CHECK (kind = ANY (ARRAY['skip_credit'::text, 'weather_credit'::text, 'lockout_courtesy'::text, 'goodwill'::text, 'referral'::text]));

CREATE TABLE public.referral_credits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id uuid REFERENCES public.referrals(id) ON DELETE SET NULL,
  referrer_user_id uuid,
  referrer_reservation_id uuid REFERENCES public.reservations(id) ON DELETE SET NULL,
  referred_user_id uuid NOT NULL,
  month_no integer NOT NULL CHECK (month_no BETWEEN 1 AND 12),
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  friend_label text NOT NULL DEFAULT '',
  label text NOT NULL DEFAULT '',
  stripe_invoice_id text,
  member_credit_id uuid REFERENCES public.member_credits(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'accrued' CHECK (status IN ('accrued', 'issued', 'void')),
  created_at timestamptz NOT NULL DEFAULT now(),
  issued_at timestamptz
);
CREATE UNIQUE INDEX referral_credits_friend_month_key ON public.referral_credits (referred_user_id, month_no);
CREATE INDEX referral_credits_referrer_idx ON public.referral_credits (referrer_user_id, created_at DESC);
CREATE INDEX referral_credits_referrer_reservation_idx ON public.referral_credits (referrer_reservation_id);
CREATE INDEX referral_credits_referral_idx ON public.referral_credits (referral_id);
CREATE INDEX referral_credits_member_credit_idx ON public.referral_credits (member_credit_id);
CREATE INDEX referral_credits_accrued_idx ON public.referral_credits (created_at) WHERE status = 'accrued';
ALTER TABLE public.referral_credits ENABLE ROW LEVEL SECURITY;
CREATE POLICY referral_credits_read_own ON public.referral_credits FOR SELECT TO authenticated
  USING (referrer_user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));
REVOKE ALL ON public.referral_credits FROM anon, authenticated;
GRANT SELECT ON public.referral_credits TO authenticated;
GRANT ALL ON public.referral_credits TO service_role;

-- One $10 credit per friend per month. The caller decides the month; this records it once, ever.
CREATE OR REPLACE FUNCTION public.referral_credit_issue(_referred_user uuid, _month_no integer, _stripe_invoice_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  ref record; res record; v_ref_user uuid; v_ref_res uuid; v_referral uuid;
  v_first text; v_last text; fl text; lbl text; lid uuid; cid uuid; amt integer := 1000;
BEGIN
  IF _referred_user IS NULL OR _month_no IS NULL OR _month_no < 1 OR _month_no > 12 THEN
    RETURN jsonb_build_object('issued', false, 'reason', 'outside_window');
  END IF;
  IF EXISTS (SELECT 1 FROM public.contacts c WHERE c.user_id = _referred_user AND c.is_test)
     OR NOT EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.user_id = _referred_user AND NOT coalesce(s.is_test, false) AND NOT coalesce(s.is_sample, false)) THEN
    RETURN jsonb_build_object('issued', false, 'reason', 'test');
  END IF;

  SELECT r.id, r.referrer_user_id INTO ref FROM public.referrals r WHERE r.referred_user_id = _referred_user LIMIT 1;
  IF ref.id IS NOT NULL THEN
    v_referral := ref.id; v_ref_user := ref.referrer_user_id;
  ELSE
    -- A neighbor who reserved on a member's link and later joined: carry that referral over.
    SELECT r.id, r.referred_by_user_id, r.referred_by_reservation_id, r.referred_by_code INTO res
    FROM public.reservations r
    WHERE NOT r.is_test_row
      AND (r.user_id = _referred_user OR lower(r.email) = (SELECT lower(u.email) FROM auth.users u WHERE u.id = _referred_user))
      AND (r.referred_by_user_id IS NOT NULL OR r.referred_by_reservation_id IS NOT NULL)
    ORDER BY r.created_at LIMIT 1;
    IF res.id IS NULL THEN RETURN jsonb_build_object('issued', false, 'reason', 'no_referral'); END IF;
    v_ref_user := res.referred_by_user_id;
    IF v_ref_user IS NULL THEN
      v_ref_res := res.referred_by_reservation_id;
      SELECT coalesce(r.user_id, (SELECT u.id FROM auth.users u WHERE lower(u.email) = lower(r.email) LIMIT 1)) INTO v_ref_user
      FROM public.reservations r WHERE r.id = v_ref_res;
    END IF;
    IF v_ref_user = _referred_user THEN RETURN jsonb_build_object('issued', false, 'reason', 'self_referral'); END IF;
    IF v_ref_user IS NOT NULL THEN
      INSERT INTO public.referrals (referrer_user_id, referred_user_id, referral_code, credit_cents, status)
      VALUES (v_ref_user, _referred_user, res.referred_by_code, 5000, 'pending')
      ON CONFLICT (referred_user_id) WHERE referred_user_id IS NOT NULL DO NOTHING
      RETURNING id INTO v_referral;
      IF v_referral IS NULL THEN SELECT r.id INTO v_referral FROM public.referrals r WHERE r.referred_user_id = _referred_user; END IF;
    END IF;
  END IF;
  IF v_ref_user IS NULL AND v_ref_res IS NULL THEN RETURN jsonb_build_object('issued', false, 'reason', 'no_referrer'); END IF;

  SELECT nullif(btrim(p.first_name), ''), nullif(btrim(p.last_name), '') INTO v_first, v_last FROM public.profiles p WHERE p.user_id = _referred_user;
  IF v_first IS NULL THEN
    SELECT nullif(btrim(r.first_name), ''), nullif(btrim(r.last_name), '') INTO v_first, v_last FROM public.reservations r
    WHERE r.user_id = _referred_user OR lower(r.email) = (SELECT lower(u.email) FROM auth.users u WHERE u.id = _referred_user)
    ORDER BY r.created_at DESC LIMIT 1;
  END IF;
  fl := CASE WHEN v_first IS NULL THEN 'Your neighbor'
             ELSE initcap(split_part(v_first, ' ', 1)) || CASE WHEN v_last IS NULL THEN '' ELSE ' ' || upper(left(v_last, 1)) || '.' END END;
  lbl := fl || ' · month ' || _month_no || ' of 12 · $' || (amt / 100);

  INSERT INTO public.referral_credits (referral_id, referrer_user_id, referrer_reservation_id, referred_user_id, month_no, amount_cents, friend_label, label, stripe_invoice_id)
  VALUES (v_referral, v_ref_user, v_ref_res, _referred_user, _month_no, amt, fl, lbl, _stripe_invoice_id)
  ON CONFLICT (referred_user_id, month_no) DO NOTHING
  RETURNING id INTO lid;
  IF lid IS NULL THEN RETURN jsonb_build_object('issued', false, 'reason', 'already_issued', 'month_no', _month_no); END IF;

  IF v_ref_user IS NOT NULL THEN
    INSERT INTO public.member_credits (user_id, kind, amount_cents, note) VALUES (v_ref_user, 'referral', amt, lbl) RETURNING id INTO cid;
    UPDATE public.referral_credits SET member_credit_id = cid, status = 'issued', issued_at = now() WHERE id = lid;
  END IF;

  INSERT INTO public.cost_entries (category, subcategory, vendor, description, amount_cents, spent_on, channel, source, external_id)
  VALUES ('marketing', 'referral_credit', 'Tidy referral program', 'Referral credit · ' || lbl, amt, (now() AT TIME ZONE 'America/New_York')::date, 'referral', 'stripe', 'referral_monthly:' || lid)
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object('issued', true, 'reason', 'ok', 'month_no', _month_no, 'ledger_id', lid, 'member_credit_id', cid, 'referrer_user_id', v_ref_user, 'label', lbl);
END $fn$;
REVOKE EXECUTE ON FUNCTION public.referral_credit_issue(uuid, integer, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.referral_credit_issue(uuid, integer, text) TO service_role;

-- Daily: credits waiting on a referrer who had only reserved, and friends who prepaid the year (no monthly payment to hang the credit on).
CREATE OR REPLACE FUNCTION public.referral_credits_tick()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE c record; s record; v_user uuid; cid uuid; settled integer := 0; prepaid integer := 0; n integer; r jsonb;
BEGIN
  FOR c IN SELECT * FROM public.referral_credits WHERE status = 'accrued' AND member_credit_id IS NULL ORDER BY created_at LIMIT 500 LOOP
    v_user := c.referrer_user_id;
    IF v_user IS NULL AND c.referrer_reservation_id IS NOT NULL THEN
      SELECT coalesce(x.user_id, (SELECT u.id FROM auth.users u WHERE lower(u.email) = lower(x.email) LIMIT 1)) INTO v_user
      FROM public.reservations x WHERE x.id = c.referrer_reservation_id;
    END IF;
    IF v_user IS NULL OR v_user = c.referred_user_id THEN CONTINUE; END IF;
    INSERT INTO public.member_credits (user_id, kind, amount_cents, note) VALUES (v_user, 'referral', c.amount_cents, c.label) RETURNING id INTO cid;
    UPDATE public.referral_credits SET referrer_user_id = v_user, member_credit_id = cid, status = 'issued', issued_at = now() WHERE id = c.id;
    settled := settled + 1;
  END LOOP;

  FOR s IN
    SELECT DISTINCT ON (sub.user_id) sub.user_id, fp.first_paid
    FROM public.subscriptions sub
    JOIN LATERAL (SELECT min(coalesce(i.paid_at, i.invoice_date::timestamptz)) first_paid FROM public.invoices i
                  WHERE i.user_id = sub.user_id AND i.status = 'paid' AND i.subscription_id IS NOT NULL) fp ON fp.first_paid IS NOT NULL
    WHERE sub.billing_period = 'yearly' AND sub.status = 'active' AND sub.pause_collection IS NULL
      AND sub.stripe_subscription_id IS NOT NULL AND NOT coalesce(sub.is_test, false) AND NOT coalesce(sub.is_sample, false)
  LOOP
    n := floor(extract(epoch FROM (now() - s.first_paid)) / 86400 / 30.4375)::integer;
    IF n BETWEEN 1 AND 12 THEN
      r := public.referral_credit_issue(s.user_id, n, NULL);
      IF (r->>'issued')::boolean THEN prepaid := prepaid + 1; END IF;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('settled', settled, 'prepaid_issued', prepaid);
END $fn$;
REVOKE EXECUTE ON FUNCTION public.referral_credits_tick() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.referral_credits_tick() TO service_role;

-- The $50 credit counts as acquisition cost the moment it is given.
CREATE OR REPLACE FUNCTION public.referral_first_credit_cost()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF NEW.status = 'credited' AND OLD.status IS DISTINCT FROM 'credited'
     AND NOT EXISTS (SELECT 1 FROM public.contacts c WHERE c.user_id = NEW.referred_user_id AND c.is_test) THEN
    INSERT INTO public.cost_entries (category, subcategory, vendor, description, amount_cents, spent_on, channel, source, external_id)
    VALUES ('marketing', 'referral_credit', 'Tidy referral program', 'Referral credit · $50', coalesce(NEW.credit_cents, 5000),
            (now() AT TIME ZONE 'America/New_York')::date, 'referral', 'stripe', 'referral_first:' || NEW.id)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $fn$;
CREATE TRIGGER referrals_first_credit_cost AFTER UPDATE OF status ON public.referrals
  FOR EACH ROW EXECUTE FUNCTION public.referral_first_credit_cost();

-- A member's own referrals: where each neighbor stands and what has been earned.
CREATE OR REPLACE FUNCTION public.my_referrals()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE me uuid := auth.uid(); my_email text; result jsonb;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  SELECT lower(u.email) INTO my_email FROM auth.users u WHERE u.id = me;
  WITH mine AS (SELECT r.id FROM public.reservations r WHERE r.user_id = me OR lower(r.email) = my_email),
  via_res AS (
    SELECT coalesce(f.user_id, (SELECT u.id FROM auth.users u WHERE lower(u.email) = lower(f.email) LIMIT 1)) AS friend,
           f.first_name, f.last_name, f.status, f.created_at
    FROM public.reservations f
    WHERE NOT f.is_test_row AND f.status <> 'canceled'
      AND (f.referred_by_user_id = me OR f.referred_by_reservation_id IN (SELECT id FROM mine))),
  via_ref AS (
    SELECT r.referred_user_id AS friend, r.status, r.created_at FROM public.referrals r
    WHERE r.referrer_user_id = me AND r.referred_user_id IS NOT NULL),
  friends AS (
    SELECT coalesce(a.friend, b.friend) AS friend, a.first_name, a.last_name, a.status AS res_status, b.status AS ref_status,
           least(a.created_at, b.created_at) AS created_at
    FROM via_res a FULL JOIN via_ref b ON a.friend = b.friend)
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'first_name', coalesce(nullif(btrim(p.first_name), ''), x.first_name),
      'last_initial', upper(left(btrim(coalesce(nullif(btrim(p.last_name), ''), x.last_name, '')), 1)),
      'stage', CASE WHEN fp.first_paid IS NOT NULL OR x.res_status = 'converted' THEN 'member' ELSE 'reserved' END,
      'first_credited', coalesce(x.ref_status = 'credited', false),
      'months_credited', coalesce(m.n, 0),
      'first_paid_at', fp.first_paid) ORDER BY x.created_at), '[]'::jsonb) INTO result
  FROM friends x
  LEFT JOIN public.profiles p ON p.user_id = x.friend
  LEFT JOIN LATERAL (SELECT min(coalesce(i.paid_at, i.invoice_date::timestamptz)) AS first_paid FROM public.invoices i
                     WHERE i.user_id = x.friend AND i.status = 'paid' AND i.subscription_id IS NOT NULL) fp ON true
  LEFT JOIN LATERAL (SELECT count(*)::integer AS n FROM public.referral_credits c
                     WHERE c.referred_user_id = x.friend AND c.status <> 'void') m ON true;
  RETURN result;
END $fn$;
REVOKE EXECUTE ON FUNCTION public.my_referrals() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_referrals() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_referral_counts()
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE since timestamptz;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT coalesce((SELECT (value #>> '{}')::timestamptz FROM public.app_settings WHERE key = 'reporting_reset_at'), '-infinity'::timestamptz) INTO since;
  RETURN jsonb_build_object(
    'signups', (SELECT count(*) FROM public.reservations r WHERE NOT r.is_test_row AND r.status <> 'canceled' AND r.created_at >= since
                AND (r.referred_by_reservation_id IS NOT NULL OR r.referred_by_user_id IS NOT NULL)),
    'share_clicks', (SELECT count(*) FROM public.founding_events e WHERE e.event = 'referral_share_click' AND NOT e.is_test AND NOT e.is_bot AND e.created_at >= since),
    'by_channel', (SELECT coalesce(jsonb_object_agg(c, n), '{}'::jsonb) FROM (SELECT coalesce(e.detail->>'channel', 'other') c, count(*) n FROM public.founding_events e
                   WHERE e.event = 'referral_share_click' AND NOT e.is_test AND NOT e.is_bot AND e.created_at >= since GROUP BY 1) t),
    'nudges_sent', (SELECT count(*) FROM public.referral_nudge_sends s WHERE s.created_at >= since AND (s.email_status = 'sent' OR s.sms_status IN ('queued','sent'))),
    'credits_cents', (SELECT coalesce(sum(e.amount_cents), 0) FROM public.cost_entries e WHERE e.subcategory = 'referral_credit' AND e.created_at >= since),
    'monthly_credits', (SELECT count(*) FROM public.referral_credits c WHERE c.status <> 'void' AND c.created_at >= since)
  );
END $function$;