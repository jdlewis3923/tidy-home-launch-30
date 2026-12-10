-- Records the live definition: a reservation cancels the converted lead's queued follow-up texts
-- (recover-1h, recover-24h, price-text-24h, plus legacy recover-2h, recover-48h, price-text-48h; queued or dry_run).
CREATE OR REPLACE FUNCTION public.founding_partial_mark_converted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE ph text := nullif(right(regexp_replace(coalesce(NEW.phone,''), '\D', '', 'g'), 10), '');
BEGIN
  WITH c AS (
    UPDATE public.founding_partial_leads SET converted_reservation_id = NEW.id, updated_at = now()
    WHERE converted_reservation_id IS NULL
      AND ((NEW.session_id IS NOT NULL AND session_id = NEW.session_id) OR (NEW.email IS NOT NULL AND email = lower(NEW.email))
        OR (ph IS NOT NULL AND right(phone, 10) = ph))
    RETURNING id),
  o AS (
    UPDATE public.sms_outbox o SET status = 'canceled', last_error = 'reserved: follow-up not needed', updated_at = now()
    FROM c WHERE o.idempotency_key IN (
        'price-text-24h:' || c.id, 'price-text-48h:' || c.id,
        'recover-1h:' || c.id, 'recover-24h:' || c.id, 'recover-2h:' || c.id, 'recover-48h:' || c.id)
      AND o.status IN ('queued','dry_run') RETURNING o.id)
  UPDATE public.founding_recovery_sends r SET status = 'canceled', updated_at = now(), detail = r.detail || '{"reason":"reserved"}'::jsonb
  FROM c WHERE r.lead_id = c.id AND r.status IN ('queued','dry_run');
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW;
END $function$;

-- Facebook caps link posts: a Facebook + Instagram reserve post that carries a jointidy.co link is never scheduled.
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
 FOREACH ch IN ARRAY ARRAY['linkedin','meta_combined'] LOOP
  label := CASE ch WHEN 'linkedin' THEN 'LinkedIn' ELSE 'Facebook + Instagram' END;
  ahead := public.social_queue_days_ahead(ch, today); filled := 0; short := false;
  IF ahead < 14 THEN
   FOR d IN SELECT g::date FROM generate_series(today + 1, today + 30, interval '1 day') g LOOP
    CONTINUE WHEN EXISTS (SELECT 1 FROM social_launch_posts s WHERE s.channel=ch AND NOT s.is_test AND s.archived_at IS NULL
      AND s.status IN ('scheduled','armed') AND s.scheduled_for IS NOT NULL AND (s.scheduled_for AT TIME ZONE 'America/New_York')::date = d);
    SELECT s.id INTO pick FROM social_launch_posts s
     WHERE s.channel=ch AND s.is_spare AND NOT s.is_test AND s.archived_at IS NULL AND s.status='draft' AND s.scheduled_for IS NULL
      AND NOT (ch='meta_combined' AND (s.caption ~* 'jointidy\.co' OR coalesce(s.template_copy,'') ~* 'jointidy\.co'))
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
END $function$;