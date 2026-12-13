-- Google Business Profile joins the app publisher; Nextdoor stays hand-posted.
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
 UPDATE social_launch_posts SET status='missed',publish_error='Missed slot; reschedule explicitly' WHERE archived_at IS NULL AND NOT is_test AND status IN ('scheduled','armed','failed') AND external_post_id IS NULL AND posted_at IS NULL AND channel<>'nextdoor' AND scheduled_for<now()-interval '10 minutes';
 IF EXISTS(SELECT 1 FROM social_launch_posts WHERE status='posting' AND NOT is_test AND archived_at IS NULL AND channel<>'linkedin') THEN RETURN; END IF;
 SELECT * INTO r FROM social_launch_posts s WHERE NOT is_test AND archived_at IS NULL AND status IN ('scheduled','armed') AND posted_at IS NULL AND external_post_id IS NULL AND linkedin_urn IS NULL AND channel IN ('facebook','instagram','meta_combined','linkedin','google_business') AND (channel NOT IN ('meta_combined','linkedin') OR theme='v4') AND (channel<>'linkedin' OR EXISTS(SELECT 1 FROM linkedin_publishing_control WHERE id=true AND enabled)) AND scheduled_for<=now() AND scheduled_for>=now()-interval '10 minutes' AND NOT EXISTS(SELECT 1 FROM social_publish_ledger l WHERE l.post_id=s.id AND l.platform=s.channel) ORDER BY scheduled_for,id LIMIT 1 FOR UPDATE;
 IF r.id IS NULL OR (_only IS NOT NULL AND r.id<>_only) THEN RETURN; END IF;
 UPDATE social_launch_posts SET status='posting' WHERE id=r.id RETURNING * INTO r; RETURN NEXT r;
END $function$;

CREATE OR REPLACE FUNCTION public.social_reserve_publish(_id uuid, _platform text, _caption text, _image_hash text, _dry_run boolean DEFAULT false, _at timestamp with time zone DEFAULT NULL::timestamp with time zone, _image_url text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p public.social_launch_posts; t timestamptz:=now(); h text; l uuid; reason text; v_image text; is_text boolean;
BEGIN
 IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('social_platform:'||_platform));
 SELECT * INTO p FROM public.social_launch_posts WHERE id=_id FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Post missing'; END IF;
 IF _dry_run AND NOT p.is_test THEN RAISE EXCEPTION 'Dry-run requires a test post'; END IF;
 IF _at IS NOT NULL AND NOT (_dry_run AND p.is_test) THEN RAISE EXCEPTION 'Clock override requires isolated dry-run'; END IF;
 t:=coalesce(_at,t); h:=public.social_caption_hash(_caption); v_image:=coalesce(nullif(trim(_image_url),''),p.image_url); is_text:=_platform='linkedin' AND p.media_kind='text';
 IF _platform NOT IN ('facebook','instagram','nextdoor','linkedin','google_business') THEN RAISE EXCEPTION 'Invalid platform'; END IF;
 IF (_platform='facebook' AND p.channel NOT IN ('facebook','meta_combined')) OR (_platform='instagram' AND p.channel NOT IN ('instagram','meta_combined')) OR (_platform IN ('nextdoor','linkedin','google_business') AND p.channel<>_platform) THEN RAISE EXCEPTION 'Wrong platform for post'; END IF;
 IF EXISTS(SELECT 1 FROM social_publish_ledger WHERE post_id=p.id AND platform=_platform) OR (p.external_post_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM social_publish_ledger WHERE post_id=p.id)) THEN RETURN jsonb_build_object('ok',false,'reason','already_attempted_or_confirmed'); END IF;
 IF p.archived_at IS NOT NULL OR p.status NOT IN ('posting','scheduled','armed') THEN reason:='not_publishable';
 ELSIF p.scheduled_for IS NULL OR p.scheduled_for>t THEN reason:='not_due';
 ELSIF p.scheduled_for<t-interval '15 minutes' THEN reason:='missed';
 ELSIF NOT is_text AND (nullif(trim(v_image),'') IS NULL OR _image_hash IS NULL OR length(_image_hash)<>64) THEN reason:='missing_image';
 ELSIF h IS NULL THEN reason:='missing_copy';
 ELSIF EXISTS(SELECT 1 FROM social_publish_ledger WHERE platform=_platform AND is_test=p.is_test AND (NOT p.is_test OR post_id IN (SELECT id FROM social_launch_posts WHERE theme=p.theme)) AND created_at>=t-interval '90 days' AND state IN ('posted','posting','dry_run') AND (content_hash=h OR (NOT is_text AND image_hash=_image_hash))) THEN reason:='repeat_within_90_days';
 ELSIF EXISTS(SELECT 1 FROM social_external_history WHERE platform=_platform AND posted_at>=t-interval '90 days' AND (content_hash=h OR (NOT is_text AND image_hash=_image_hash))) AND NOT p.is_test THEN reason:='repeat_within_90_days';
 ELSIF EXISTS(SELECT 1 FROM social_publish_ledger WHERE platform=_platform AND is_test=p.is_test AND (NOT p.is_test OR post_id IN (SELECT id FROM social_launch_posts WHERE theme=p.theme)) AND scheduled_for=p.scheduled_for) THEN reason:='slot_already_used';
 ELSIF EXISTS(SELECT 1 FROM social_launch_posts o WHERE o.id<>p.id AND o.is_test=p.is_test AND (NOT p.is_test OR o.theme=p.theme) AND o.archived_at IS NULL AND o.status IN ('scheduled','armed','posting') AND o.scheduled_for<p.scheduled_for AND ((_platform='facebook' AND o.channel IN ('facebook','meta_combined')) OR (_platform='instagram' AND o.channel IN ('instagram','meta_combined')) OR o.channel=_platform) AND NOT EXISTS(SELECT 1 FROM social_publish_ledger q WHERE q.post_id=o.id AND q.platform=_platform AND q.webhook_accepted_at IS NOT NULL)) THEN reason:='earlier_post_pending'; END IF;
 IF reason IS NOT NULL THEN UPDATE social_launch_posts SET status=CASE WHEN reason='missed' THEN 'missed' ELSE 'blocked' END,publish_error=reason WHERE id=p.id; RETURN jsonb_build_object('ok',false,'reason',reason); END IF;
 UPDATE social_launch_posts SET image_hash=CASE WHEN is_text THEN NULL ELSE _image_hash END,rendered_caption=_caption WHERE id=p.id;
 INSERT INTO social_publish_ledger(post_id,platform,scheduled_for,caption,content_hash,image_url,image_hash,state,is_test,created_at) VALUES(p.id,_platform,p.scheduled_for,_caption,h,CASE WHEN is_text THEN '' ELSE v_image END,CASE WHEN is_text THEN '' ELSE _image_hash END,CASE WHEN _dry_run THEN 'dry_run' ELSE 'posting' END,p.is_test,t) RETURNING id INTO l;
 RETURN jsonb_build_object('ok',true,'ledger_id',l,'caption',_caption,'image_url',CASE WHEN is_text THEN NULL ELSE v_image END,'image_hash',_image_hash,'scheduled_for',p.scheduled_for);
END $function$;

-- Hand marking stays for Nextdoor only; Google is confirmed by the publisher.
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

-- Owner approval of the conversion drafts (source_key 'conv:…'). Approve = scheduled; reject = archived.
CREATE OR REPLACE FUNCTION public.admin_social_approve(_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ok int; late int;
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
 SELECT count(*) INTO late FROM social_launch_posts WHERE id=ANY(_ids) AND status='draft' AND archived_at IS NULL AND source_key LIKE 'conv:%' AND scheduled_for<=now();
 UPDATE social_launch_posts SET status='scheduled',waiting_reason=NULL,manual_schedule=true,updated_at=now()
  WHERE id=ANY(_ids) AND status='draft' AND archived_at IS NULL AND source_key LIKE 'conv:%' AND scheduled_for>now();
 GET DIAGNOSTICS ok=ROW_COUNT;
 RETURN jsonb_build_object('approved',ok,'time_passed',late);
END $function$;
CREATE OR REPLACE FUNCTION public.admin_social_reject(_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n int;
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
 UPDATE social_launch_posts SET status='archived',archived_at=now(),archive_reason='Rejected by owner at approval',updated_at=now()
  WHERE id=ANY(_ids) AND status='draft' AND archived_at IS NULL AND source_key LIKE 'conv:%';
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN jsonb_build_object('rejected',n);
END $function$;
REVOKE ALL ON FUNCTION public.admin_social_approve(uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_social_reject(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_social_approve(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_social_reject(uuid[]) TO authenticated;

-- Slots that did not go out within 30 minutes, last 7 days. Read by Admin Health and by the publisher (digest alerts).
CREATE OR REPLACE FUNCTION public.social_overdue_slots()
 RETURNS TABLE(id uuid, channel text, scheduled_for timestamptz, status text, title text, reason text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF NOT (public.is_privileged_caller() OR public.has_role(auth.uid(),'admin')) THEN RAISE EXCEPTION 'forbidden'; END IF;
 RETURN QUERY SELECT s.id, s.channel, s.scheduled_for, s.status, s.title,
  CASE WHEN s.status='draft' THEN 'Not approved before its time'
       WHEN s.status='unconfirmed' THEN 'Sent to LinkedIn, no confirmation came back'
       WHEN s.channel='nextdoor' THEN 'Waiting to be posted by hand on Nextdoor'
       WHEN s.status='posting' THEN 'Started, result unknown'
       ELSE coalesce(nullif(s.publish_error,''),'Did not publish') END
  FROM social_launch_posts s
  WHERE NOT s.is_test AND s.archived_at IS NULL AND s.posted_at IS NULL
   AND s.scheduled_for BETWEEN now()-interval '7 days' AND now()-interval '30 minutes'
   AND (s.status IN ('scheduled','armed','posting','missed','blocked','failed','unconfirmed') OR (s.status='draft' AND s.source_key LIKE 'conv:%'))
  ORDER BY s.scheduled_for DESC;
END $function$;
REVOKE ALL ON FUNCTION public.social_overdue_slots() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.social_overdue_slots() TO authenticated, service_role;

INSERT INTO app_settings(key,value) VALUES('google_business_location','"accounts/110810086287633891216/locations/16355841415349531484"'::jsonb)
 ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value, updated_at=now();
UPDATE app_settings SET value = jsonb_build_object(
  'linkedin', jsonb_build_object('from','2026-12-12','to','2027-01-11'),
  'meta_combined', jsonb_build_object('from','2026-12-12','to','2027-01-11'),
  'nextdoor', jsonb_build_object('from','2026-12-12','to','2027-01-11'),
  'google_business', jsonb_build_object('from','2026-12-12','to','2027-01-11')), updated_at=now()
 WHERE key='social_v4_dates';