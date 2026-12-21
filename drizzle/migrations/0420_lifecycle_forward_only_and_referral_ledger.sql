DO $$ DECLARE d text; BEGIN
SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE proname='lifecycle_dispatch_internal' AND pronamespace='public'::regnamespace;
d:=replace(d,' IF r.stage IS NOT NULL AND is_change THEN',E' IF _simulation_id IS NULL AND (NOT r.live OR r.live_since IS NULL OR _at<r.live_since) THEN\n  RETURN jsonb_build_object(''event_id'',eid,''messages'',''[]''::jsonb,''held'',coalesce(r.hold_reason,''not live''));\n END IF;\n IF r.stage IS NOT NULL AND is_change THEN');
d:=replace(d,$a$WHEN t.key LIKE 'visit_rating_%' THEN interval '1 hour' ELSE interval '0' END$a$,$b$WHEN t.key LIKE 'visit_rating_%' THEN interval '1 hour' WHEN _event='REFERRAL' THEN interval '1 day' ELSE interval '0' END$b$);
EXECUTE d;
END $$;
CREATE OR REPLACE FUNCTION public.lifecycle_referral_checks(_user uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
DECLARE n int; score int; rid uuid; first_at timestamptz; third_at timestamptz;
BEGIN
IF _user IS NULL THEN RETURN; END IF;
SELECT count(*),min(completed_at) INTO n,first_at FROM jobber_visits WHERE user_id=_user AND status='complete' AND NOT coalesce(is_test,false) AND deleted_at IS NULL;
IF n=0 THEN SELECT count(*),min(completed_at) INTO n,first_at FROM visits WHERE user_id=_user AND status::text='complete' AND NOT coalesce(is_sample,false) AND NOT coalesce(is_redo,false); END IF;
IF n>=1 AND first_at IS NOT NULL THEN SELECT id INTO rid FROM referrals WHERE referred_user_id=_user ORDER BY created_at LIMIT 1;
IF rid IS NOT NULL THEN PERFORM lifecycle_emit_user(_user,'REFERRAL_FRIEND','referral:'||rid||':friend-visit','{}',first_at); END IF; END IF;
IF n>=3 THEN
SELECT completed_at INTO third_at FROM jobber_visits WHERE user_id=_user AND status='complete' AND NOT coalesce(is_test,false) AND deleted_at IS NULL ORDER BY completed_at LIMIT 1 OFFSET 2;
IF third_at IS NULL THEN SELECT completed_at INTO third_at FROM visits WHERE user_id=_user AND status::text='complete' AND NOT coalesce(is_sample,false) AND NOT coalesce(is_redo,false) ORDER BY completed_at LIMIT 1 OFFSET 2; END IF;
SELECT coalesce(stars,rating) INTO score FROM visit_ratings WHERE user_id=_user AND coalesce(stars,rating) IS NOT NULL ORDER BY created_at DESC LIMIT 1;
IF score>=4 AND third_at IS NOT NULL THEN PERFORM lifecycle_emit_user(_user,'REFERRAL','member:'||_user||':visit3','{}',third_at); END IF; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.lifecycle_monthly_credit_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='public' AS $$
BEGIN
IF NEW.status='issued' AND NEW.referrer_user_id IS NOT NULL AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM 'issued') THEN
PERFORM lifecycle_emit_user(NEW.referrer_user_id,'REFERRAL_CREDIT','referral-month-credit:'||NEW.id,jsonb_build_object('amount',public.lifecycle_money(NEW.amount_cents),'friend_label',NEW.friend_label,'credit_label',NEW.label,'month_no',NEW.month_no),coalesce(NEW.issued_at,now())); END IF;
RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lifecycle_monthly_credit_event ON public.referral_credits;
CREATE TRIGGER lifecycle_monthly_credit_event AFTER INSERT OR UPDATE OF status ON public.referral_credits FOR EACH ROW EXECUTE FUNCTION public.lifecycle_monthly_credit_event();