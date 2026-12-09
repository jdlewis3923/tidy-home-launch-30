CREATE OR REPLACE FUNCTION public.social_queue_days_ahead(_channel text, _today date) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(min(g.n) - 1, 120) FROM generate_series(1,120) g(n)
 WHERE NOT EXISTS (SELECT 1 FROM social_launch_posts s WHERE s.channel=_channel AND NOT s.is_test AND s.archived_at IS NULL
   AND s.status IN ('scheduled','armed') AND s.scheduled_for IS NOT NULL
   AND (s.scheduled_for AT TIME ZONE 'America/New_York')::date = _today + g.n)
$$;
REVOKE ALL ON FUNCTION public.social_queue_days_ahead(text,date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_queue_days_ahead(text,date) TO service_role;

CREATE OR REPLACE FUNCTION public.social_queue_reserve(_channel text) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT count(*)::int FROM social_launch_posts s WHERE s.channel=_channel AND s.is_spare AND NOT s.is_test AND s.archived_at IS NULL
  AND s.status='draft' AND s.scheduled_for IS NULL AND s.theme='content-engine' AND s.image_url IS NOT NULL
  AND s.posted_at IS NULL AND s.external_post_id IS NULL AND s.linkedin_urn IS NULL
  AND NOT EXISTS (SELECT 1 FROM social_publish_ledger l WHERE l.post_id=s.id)
$$;
REVOKE ALL ON FUNCTION public.social_queue_reserve(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_queue_reserve(text) TO service_role;

-- Tops each channel up to 30 queued days from the prepared reserve when fewer than 14 are queued.
-- Never touches a post that was attempted, posted or confirmed; never reschedules an existing post.
CREATE OR REPLACE FUNCTION public.social_queue_refill() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ch text; today date := (now() AT TIME ZONE 'America/New_York')::date; d date; ahead int; filled int; pick uuid; reserve int; short boolean; label text; result jsonb := '{}'::jsonb;
BEGIN
 IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('social_queue_refill'));
 FOREACH ch IN ARRAY ARRAY['linkedin','meta_combined'] LOOP
  label := CASE ch WHEN 'linkedin' THEN 'LinkedIn' ELSE 'Facebook + Instagram' END;
  ahead := public.social_queue_days_ahead(ch, today); filled := 0; short := false;
  IF ahead < 14 THEN
   FOR d IN SELECT g::date FROM generate_series(today + 1, today + 30, interval '1 day') g LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM social_launch_posts s WHERE s.channel=ch AND NOT s.is_test AND s.archived_at IS NULL
      AND s.status IN ('scheduled','armed') AND s.scheduled_for IS NOT NULL AND (s.scheduled_for AT TIME ZONE 'America/New_York')::date = d);
    SELECT s.id INTO pick FROM social_launch_posts s
     WHERE s.channel=ch AND s.is_spare AND NOT s.is_test AND s.archived_at IS NULL AND s.status='draft' AND s.scheduled_for IS NULL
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
      scheduled_for = ((d::text || CASE ch WHEN 'linkedin' THEN ' 08:45' ELSE ' 12:30' END)::timestamp AT TIME ZONE 'America/New_York'),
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
END $$;
REVOKE ALL ON FUNCTION public.social_queue_refill() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_queue_refill() TO service_role;

CREATE OR REPLACE FUNCTION public.admin_social_queue() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE today date := (now() AT TIME ZONE 'America/New_York')::date; out jsonb := '[]'::jsonb; ch text; ahead int; last record;
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'forbidden'; END IF;
 FOREACH ch IN ARRAY ARRAY['linkedin','meta_combined'] LOOP
  ahead := public.social_queue_days_ahead(ch, today);
  SELECT s.posted_at, coalesce(s.linkedin_url, NULL) AS url INTO last FROM social_launch_posts s
   WHERE s.channel=ch AND NOT s.is_test AND s.archived_at IS NULL AND s.status='posted' AND s.posted_at IS NOT NULL ORDER BY s.posted_at DESC LIMIT 1;
  out := out || jsonb_build_object(
   'channel', ch, 'days_ahead', ahead, 'queued_through', CASE WHEN ahead > 0 THEN today + ahead END, 'first_empty_day', today + ahead + 1,
   'posts_today', (SELECT count(*) FROM social_launch_posts s WHERE s.channel=ch AND NOT s.is_test AND s.archived_at IS NULL AND s.scheduled_for IS NOT NULL
      AND s.status IN ('scheduled','armed','posting','posted','unconfirmed') AND (s.scheduled_for AT TIME ZONE 'America/New_York')::date = today),
   'future_posts', (SELECT count(*) FROM social_launch_posts s WHERE s.channel=ch AND NOT s.is_test AND s.archived_at IS NULL AND s.status IN ('scheduled','armed') AND s.scheduled_for > now()),
   'reserve', public.social_queue_reserve(ch),
   'last_posted_at', last.posted_at, 'last_post_url', last.url,
   'unconfirmed', (SELECT count(*) FROM social_launch_posts s WHERE s.channel=ch AND NOT s.is_test AND s.archived_at IS NULL AND s.status='unconfirmed'));
 END LOOP;
 RETURN out;
END $$;
REVOKE ALL ON FUNCTION public.admin_social_queue() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_social_queue() TO authenticated, service_role;