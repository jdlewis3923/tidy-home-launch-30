-- Google Business Profile joins Nextdoor as a hand-posted channel: queued and topped up by the app, never auto-posted or auto-marked.
ALTER TABLE public.social_launch_posts DROP CONSTRAINT IF EXISTS social_launch_posts_channel_check;
ALTER TABLE public.social_launch_posts ADD CONSTRAINT social_launch_posts_channel_check CHECK (channel = ANY (ARRAY['nextdoor','instagram','facebook','meta_combined','linkedin','google_business']));

CREATE OR REPLACE FUNCTION public.claim_due_social_posts(_limit integer DEFAULT 10, _only uuid DEFAULT NULL::uuid)
 RETURNS SETOF social_launch_posts
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.social_launch_posts;
BEGIN
 IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('social_single_publisher'));
 UPDATE social_launch_posts SET status='missed',publish_error='Missed slot; reschedule explicitly' WHERE archived_at IS NULL AND NOT is_test AND status IN ('scheduled','armed','failed') AND external_post_id IS NULL AND posted_at IS NULL AND channel NOT IN ('nextdoor','google_business') AND scheduled_for<now()-interval '5 minutes';
 IF EXISTS(SELECT 1 FROM social_launch_posts WHERE status='posting' AND NOT is_test AND archived_at IS NULL AND channel<>'linkedin') THEN RETURN; END IF;
 SELECT * INTO r FROM social_launch_posts s WHERE NOT is_test AND archived_at IS NULL AND status IN ('scheduled','armed') AND posted_at IS NULL AND external_post_id IS NULL AND linkedin_urn IS NULL AND channel IN ('facebook','instagram','meta_combined','linkedin') AND (channel<>'linkedin' OR EXISTS(SELECT 1 FROM linkedin_publishing_control WHERE id=true AND enabled)) AND scheduled_for<=now() AND scheduled_for>=now()-interval '5 minutes' AND NOT EXISTS(SELECT 1 FROM social_publish_ledger l WHERE l.post_id=s.id AND l.platform=s.channel) ORDER BY scheduled_for,id LIMIT 1 FOR UPDATE;
 IF r.id IS NULL OR (_only IS NOT NULL AND r.id<>_only) THEN RETURN; END IF;
 UPDATE social_launch_posts SET status='posting' WHERE id=r.id RETURNING * INTO r; RETURN NEXT r;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_mark_social_posted(_id uuid, _external text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p public.social_launch_posts;
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
 SELECT * INTO p FROM public.social_launch_posts WHERE id=_id;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Post missing'; END IF;
 IF p.channel NOT IN ('nextdoor','google_business') THEN RAISE EXCEPTION 'Manual marking is allowed for Nextdoor and Google Business Profile only; other platforms confirm through the app publisher'; END IF;
 IF p.posted_at IS NOT NULL OR p.external_post_id IS NOT NULL THEN RAISE EXCEPTION 'Already marked posted'; END IF;
 UPDATE public.social_launch_posts SET status='posted',posted_at=now(),external_post_id=coalesce(_external,p.channel||':manual'),publish_error=NULL,updated_at=now() WHERE id=p.id;
END $function$;