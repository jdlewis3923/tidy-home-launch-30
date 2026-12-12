-- Instagram/Facebook and LinkedIn publish only approved v4 posts: the publisher never claims an older post on these channels,
-- the LinkedIn enable step never re-schedules older drafts, and the daily top-up never dates old reserve posts for them.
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
 SELECT * INTO r FROM social_launch_posts s WHERE NOT is_test AND archived_at IS NULL AND status IN ('scheduled','armed') AND posted_at IS NULL AND external_post_id IS NULL AND linkedin_urn IS NULL AND channel IN ('facebook','instagram','meta_combined','linkedin') AND (channel NOT IN ('meta_combined','linkedin') OR theme='v4') AND (channel<>'linkedin' OR EXISTS(SELECT 1 FROM linkedin_publishing_control WHERE id=true AND enabled)) AND scheduled_for<=now() AND scheduled_for>=now()-interval '5 minutes' AND NOT EXISTS(SELECT 1 FROM social_publish_ledger l WHERE l.post_id=s.id AND l.platform=s.channel) ORDER BY scheduled_for,id LIMIT 1 FOR UPDATE;
 IF r.id IS NULL OR (_only IS NOT NULL AND r.id<>_only) THEN RETURN; END IF;
 UPDATE social_launch_posts SET status='posting' WHERE id=r.id RETURNING * INTO r; RETURN NEXT r;
END $function$;
CREATE OR REPLACE FUNCTION public.linkedin_enable_calendar()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE c public.linkedin_publishing_control;
BEGIN
 IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
 SELECT * INTO c FROM linkedin_publishing_control WHERE id=true FOR UPDATE;
 IF c.photo_test_id IS NULL OR c.text_test_id IS NULL OR (SELECT count(*) FROM social_launch_posts WHERE id IN (c.photo_test_id,c.text_test_id) AND status='posted' AND posted_at IS NOT NULL AND external_post_id IS NOT NULL)<>2 THEN RAISE EXCEPTION 'Photo and text test posts must both be confirmed live'; END IF;
 UPDATE social_launch_posts s SET status='scheduled',publish_error=null WHERE channel='linkedin' AND archived_at IS NULL AND NOT is_test AND theme='v4' AND status='draft' AND scheduled_for>now() AND linkedin_urn IS NULL AND NOT EXISTS(SELECT 1 FROM social_publish_ledger l WHERE l.post_id=s.id);
 UPDATE linkedin_publishing_control SET enabled=true,updated_at=now() WHERE id=true;
END $function$;
CREATE OR REPLACE FUNCTION public.social_queue_refill()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ch text; today date := (now() AT TIME ZONE 'America/New_York')::date; d date; ahead int; filled int; pick uuid; reserve int; short boolean; label text; result jsonb := '{}'::jsonb;
BEGIN
 IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('social_queue_refill'));
 FOREACH ch IN ARRAY ARRAY['linkedin','meta_combined','nextdoor','google_business'] LOOP
  label := CASE ch WHEN 'linkedin' THEN 'LinkedIn' WHEN 'nextdoor' THEN 'Nextdoor' WHEN 'google_business' THEN 'Google Business Profile' ELSE 'Facebook + Instagram' END;
  -- Instagram/Facebook and LinkedIn are filled only by approved v4 posts; old reserve posts are never dated for them.
  IF ch IN ('linkedin','meta_combined') THEN result := result || jsonb_build_object(ch, jsonb_build_object('v4_only', true)); CONTINUE; END IF;
  -- Channels the owner has put on hold (app_settings.social_hold_channels) are not topped up and raise no queue alerts.
   IF EXISTS (SELECT 1 FROM app_settings a WHERE a.key='social_hold_channels' AND a.value ? ch) THEN
    result := result || jsonb_build_object(ch, jsonb_build_object('held', true)); CONTINUE;
   END IF;
   ahead := public.social_queue_days_ahead(ch, today); filled := 0; short := false;
  IF ahead < 14 THEN
   FOR d IN SELECT g::date FROM generate_series(today + 1, today + 30, interval '1 day') g LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM social_launch_posts s WHERE s.channel=ch AND NOT s.is_test AND s.archived_at IS NULL
      AND s.status IN ('scheduled','armed') AND s.scheduled_for IS NOT NULL AND (s.scheduled_for AT TIME ZONE 'America/New_York')::date = d);
    SELECT s.id INTO pick FROM social_launch_posts s
     WHERE s.channel=ch AND s.is_spare AND NOT s.is_test AND s.archived_at IS NULL AND s.status='draft' AND s.scheduled_for IS NULL
      AND NOT (ch='meta_combined' AND (s.caption ~* 'jointidy\.co' OR coalesce(s.template_copy,'') ~* 'jointidy\.co'))
      AND NOT (d > DATE '2027-01-04' AND s.caption ~* 'giveaway|sorteo')
      AND s.theme='content-engine' AND s.image_url IS NOT NULL AND s.posted_at IS NULL AND s.external_post_id IS NULL AND s.linkedin_urn IS NULL
      AND NOT EXISTS (SELECT 1 FROM social_publish_ledger l WHERE l.post_id=s.id)
      AND NOT EXISTS (SELECT 1 FROM social_launch_posts q WHERE q.channel=ch AND NOT q.is_test AND q.archived_at IS NULL AND q.scheduled_for IS NOT NULL
        AND q.status IN ('scheduled','armed','posting','posted','unconfirmed') AND q.image_subject IS NOT DISTINCT FROM s.image_subject
        AND (q.scheduled_for AT TIME ZONE 'America/New_York')::date IN (d - 1, d + 1))
      AND (SELECT count(*) FROM social_launch_posts q WHERE q.channel=ch AND NOT q.is_test AND q.archived_at IS NULL AND q.scheduled_for IS NOT NULL
        AND q.status IN ('scheduled','armed','posting','posted','unconfirmed') AND q.image_subject IS NOT DISTINCT FROM s.image_subject
        AND (q.scheduled_for AT TIME ZONE 'America/New_York')::date BETWEEN d - 6 AND d + 6) < 2
     ORDER BY s.post_number LIMIT 1 FOR UPDATE SKIP LOCKED;
    IF pick IS NULL THEN short := true; CONTINUE; END IF;
    UPDATE social_launch_posts SET
      scheduled_for = ((d::text || CASE ch WHEN 'linkedin' THEN ' 08:45' WHEN 'nextdoor' THEN ' 10:30' WHEN 'google_business' THEN ' 11:30' ELSE ' 12:30' END)::timestamp AT TIME ZONE 'America/New_York'),
      status='scheduled', is_spare=false, manual_schedule=true, waiting_reason=NULL, publish_error=NULL,
      notes=concat_ws(E'\n', notes, 'Scheduled from the reserve by the daily top-up on ' || today::text)
     WHERE id=pick;
    filled := filled + 1; pick := NULL;
   END LOOP;
   ahead := public.social_queue_days_ahead(ch, today);
  END IF;
  reserve := public.social_queue_reserve(ch);
  IF short THEN
   INSERT INTO admin_alerts(alert_type,title,body,level,category,tier,dedupe_key,action_url,action_label,context)
   VALUES('operations_action', label || ': reserve posts ran out',
    'The daily top-up could not fill every day for the next 30 days. ' || ahead || ' days are queued and ' || reserve || ' reserve posts remain. More posts need to be prepared.',
    'action','operations','digest','social_refill_failed:'||ch||':'||today::text,'/admin/social','Open social calendar',
    jsonb_build_object('channel',ch,'days_ahead',ahead,'reserve',reserve)) ON CONFLICT(dedupe_key) DO NOTHING;
  END IF;
  IF ahead < 7 THEN
   INSERT INTO admin_alerts(alert_type,title,body,level,category,tier,dedupe_key,action_url,action_label,context,what,why_today,if_ignored)
   VALUES('operations_action', label || ': only ' || ahead || ' days of posts queued',
    'Fewer than 7 days are queued and the reserve has ' || reserve || ' posts.',
    'critical','operations','urgent','social_buffer_low:'||ch||':'||today::text,'/admin/social','Open social calendar',
    jsonb_build_object('channel',ch,'days_ahead',ahead,'reserve',reserve),
    label || ' has ' || ahead || ' days of posts queued', 'Daily posting stops when the queue is empty', 'A day passes with no post')
   ON CONFLICT(dedupe_key) DO NOTHING;
  ELSIF reserve < 14 THEN
   INSERT INTO admin_alerts(alert_type,title,body,level,category,tier,dedupe_key,action_url,action_label,context)
   VALUES('operations_action', label || ': ' || reserve || ' reserve posts left',
    ahead || ' days are queued. The next top-up needs about 16 reserve posts.',
    'warning','operations','digest','social_reserve_low:'||ch||':'||to_char(today,'IYYY-IW'),'/admin/social','Open social calendar',
    jsonb_build_object('channel',ch,'days_ahead',ahead,'reserve',reserve)) ON CONFLICT(dedupe_key) DO NOTHING;
  END IF;
  result := result || jsonb_build_object(ch, jsonb_build_object('days_ahead',ahead,'filled',filled,'reserve',reserve,'short',short));
 END LOOP;
 RETURN result;
END $function$;
