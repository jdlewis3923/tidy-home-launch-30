CREATE OR REPLACE FUNCTION public.reservation_referral_fill() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE c text; ref text := upper(trim(coalesce(NEW.referred_by_code, ''))); r record; p record;
BEGIN
  IF NEW.referral_code IS NULL THEN
    LOOP
      c := 'TIDY-' || upper(substr(translate(replace(gen_random_uuid()::text, '-', ''), '01', ''), 1, 5));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.reservations WHERE referral_code = c) AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE referral_code = c);
    END LOOP;
    NEW.referral_code := c;
  END IF;
  IF ref <> '' AND NEW.referred_by_reservation_id IS NULL AND NEW.referred_by_user_id IS NULL THEN
    NEW.referred_by_code := left(ref, 20);
    SELECT id, email INTO r FROM public.reservations WHERE referral_code = ref LIMIT 1;
    IF r.id IS NOT NULL AND lower(r.email) <> lower(NEW.email) THEN NEW.referred_by_reservation_id := r.id; END IF;
    IF r.id IS NULL THEN
      SELECT user_id INTO p FROM public.profiles WHERE upper(referral_code) = ref LIMIT 1;
      IF p.user_id IS NOT NULL AND p.user_id IS DISTINCT FROM NEW.user_id THEN NEW.referred_by_user_id := p.user_id; END IF;
    END IF;
    IF NEW.referred_by_reservation_id IS NULL AND NEW.referred_by_user_id IS NULL THEN NEW.referred_by_code := NULL; END IF;
  END IF;
  RETURN NEW;
END $$;