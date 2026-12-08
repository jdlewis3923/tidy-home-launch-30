CREATE OR REPLACE FUNCTION public.admin_addon_pro_pay()
RETURNS TABLE(addon_key text, pro_pay_pct numeric, added_minutes jsonb)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'admin only' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT c.addon_key::text, c.pro_pay_pct::numeric, to_jsonb(c.added_minutes) FROM public.addon_catalog c WHERE c.is_active;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_addon_pro_pay() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_addon_pro_pay() TO authenticated, service_role;