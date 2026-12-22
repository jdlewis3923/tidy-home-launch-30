CREATE OR REPLACE FUNCTION public.member_guide_accepted(_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT EXISTS(SELECT 1 FROM public.member_guide_acceptances WHERE user_id=_user AND version IN ('2026-12-04','2026-12-21')) $function$;