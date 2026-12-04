CREATE OR REPLACE FUNCTION public.claim_member_reservations() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); member_email text; claimed integer;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'unauthorized'; END IF;
 SELECT lower(email) INTO member_email FROM auth.users WHERE id=uid AND email_confirmed_at IS NOT NULL;
 IF member_email IS NULL THEN RAISE EXCEPTION 'confirmed_email_required'; END IF;
 UPDATE public.reservations SET user_id=uid,updated_at=now() WHERE lower(email)=member_email AND user_id IS NULL AND status<>'canceled';
 GET DIAGNOSTICS claimed=ROW_COUNT;
 RETURN claimed;
END $$;
REVOKE ALL ON FUNCTION public.claim_member_reservations() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.claim_member_reservations() TO authenticated;