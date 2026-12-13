CREATE OR REPLACE FUNCTION public.linkedin_confirm_public(_post uuid, _urn text, _url text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE l public.social_publish_ledger; p public.social_launch_posts;
BEGIN
 IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
 IF _urn !~ '^urn:li:(share|ugcPost|activity):\d+$' OR _url !~ '^https://www\.linkedin\.com/' THEN RAISE EXCEPTION 'Invalid LinkedIn reference'; END IF;
 SELECT * INTO p FROM social_launch_posts WHERE id=_post AND channel='linkedin' FOR UPDATE;
 IF p.id IS NULL OR p.status NOT IN ('unconfirmed','posting') OR p.linkedin_urn IS NOT NULL THEN RETURN false; END IF;
 SELECT * INTO l FROM social_publish_ledger WHERE post_id=_post AND platform='linkedin' AND webhook_accepted_at IS NOT NULL AND platform_post_id IS NULL FOR UPDATE;
 IF l.id IS NULL THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM social_launch_posts WHERE linkedin_urn=_urn) THEN RETURN false; END IF;
 UPDATE social_publish_ledger SET state='posted',platform_post_id=_urn,post_url=_url,confirmed_at=now(),error=null WHERE id=l.id;
 UPDATE social_launch_posts SET linkedin_urn=_urn,linkedin_url=_url,status='posted',posted_at=coalesce(posted_at,l.webhook_accepted_at),external_post_id='linkedin:'||_urn,publish_error=null,updated_at=now() WHERE id=_post;
 UPDATE admin_alerts SET resolved_at=now() WHERE dedupe_key IN ('linkedin_unconfirmed:'||_post::text,'social_slot_missed:'||_post::text) AND resolved_at IS NULL;
 RETURN true;
END $function$;
REVOKE ALL ON FUNCTION public.linkedin_confirm_public(uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.linkedin_confirm_public(uuid,text,text) TO service_role;