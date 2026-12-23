-- REFERENCE ONLY (applied directly with query_database on 2026-12-23). NOT a migration.
-- One sales department: automated sales follow-ups stop once the Sales desk owns the conversation;
-- founding-only offers stop after Jan 10 (ET) or when a ZIP's founding spots are gone.

CREATE OR REPLACE FUNCTION public.founding_offer_open(_zip text, _at timestamptz DEFAULT now())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
  SELECT public.founding_open(_at)
     AND (public.founding_hood(left(trim(coalesce(_zip,'')),5)) IS NULL OR public.founding_spots_left(_zip) > 0)
$$;

CREATE OR REPLACE FUNCTION public.outreach_suppressed(_phone text, _email text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE d text := right(regexp_replace(coalesce(_phone,''),'\D','','g'),10); e text := lower(trim(coalesce(_email,'')));
BEGIN
  IF length(d) = 10 THEN
    IF EXISTS (SELECT 1 FROM public.leads l WHERE l.details ? 'pipeline'
               AND right(regexp_replace(coalesce(l.phone,''),'\D','','g'),10) = d) THEN RETURN 'sales_desk_owns_conversation'; END IF;
    IF EXISTS (SELECT 1 FROM public.support_conversations c
               WHERE right(regexp_replace(coalesce(c.customer_phone_e164,''),'\D','','g'),10) = d
                 AND c.created_at > now() - interval '90 days') THEN RETURN 'customer_in_text_conversation'; END IF;
  END IF;
  IF e LIKE '%@%' THEN
    IF EXISTS (SELECT 1 FROM public.leads l WHERE l.details ? 'pipeline' AND lower(trim(l.email)) = e) THEN RETURN 'sales_desk_owns_conversation'; END IF;
    IF EXISTS (SELECT 1 FROM public.support_conversations c WHERE lower(trim(c.customer_email)) = e
               AND c.created_at > now() - interval '90 days') THEN RETURN 'customer_in_conversation'; END IF;
  END IF;
  RETURN NULL;
END $$;

-- Cancels queued automated SALES messages that would duplicate the Sales desk or a closed founding offer.
CREATE OR REPLACE FUNCTION public.sales_outreach_sweep()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE r record; why text; n_mq int := 0; n_sms int := 0; n_frs int := 0;
  founding_only text[] := ARRAY['popup_sms14d','popup_email14d','price_seen_email21d','res_started_sms3d','founding_full_email0','founding_full_sms0','founding_full_offer_sms','reserved_email_perks'];
BEGIN
  FOR r IN SELECT q.id, q.template_key, q.stage, c.phone, c.email, c.zip FROM public.message_queue q JOIN public.contacts c ON c.id = q.contact_id
           WHERE q.status = 'queued' AND (q.stage IN ('PRICE_SEEN','POPUP','RES_STARTED','CHECKOUT_ABANDONED','CONVERTING','CUSTOM_QUOTE','COLD','FOUNDING_FULL')
                                          OR q.template_key = ANY(founding_only)) LOOP
    why := NULL;
    IF r.template_key = ANY(founding_only) AND NOT public.founding_offer_open(r.zip) THEN why := 'founding_offer_closed'; END IF;
    IF why IS NULL AND r.stage IN ('PRICE_SEEN','POPUP','RES_STARTED','CHECKOUT_ABANDONED','CONVERTING','CUSTOM_QUOTE','COLD','FOUNDING_FULL') THEN
      why := public.outreach_suppressed(r.phone, r.email);
    END IF;
    IF why IS NOT NULL THEN
      UPDATE public.message_queue SET status = 'cancelled', error = 'suppressed: ' || why WHERE id = r.id AND status = 'queued';
      n_mq := n_mq + 1;
    END IF;
  END LOOP;
  FOR r IN SELECT o.id, o.to_phone_e164, o.template_name, s.lead_id, l.zip, l.email FROM public.sms_outbox o
           LEFT JOIN public.founding_recovery_sends s ON s.sms_key = o.idempotency_key
           LEFT JOIN public.founding_partial_leads l ON l.id = s.lead_id
           WHERE o.status = 'queued' AND o.template_name IN ('founding_recovery_1h','founding_recovery_24h','founding_price_text_followup') LOOP
    why := CASE WHEN NOT public.founding_offer_open(r.zip) THEN 'founding_offer_closed' ELSE public.outreach_suppressed(r.to_phone_e164, r.email) END;
    IF why IS NOT NULL THEN
      UPDATE public.sms_outbox SET status = 'canceled', last_error = 'suppressed: ' || why, updated_at = now() WHERE id = r.id AND status = 'queued';
      n_sms := n_sms + 1;
    END IF;
  END LOOP;
  FOR r IN SELECT s.id, l.zip, l.email, l.phone FROM public.founding_recovery_sends s JOIN public.founding_partial_leads l ON l.id = s.lead_id
           WHERE s.status = 'queued' AND s.channel = 'email' LOOP
    why := CASE WHEN NOT public.founding_offer_open(r.zip) THEN 'founding_offer_closed' ELSE public.outreach_suppressed(r.phone, r.email) END;
    IF why IS NOT NULL THEN
      UPDATE public.founding_recovery_sends SET status = 'canceled', updated_at = now(), detail = coalesce(detail,'{}') || jsonb_build_object('reason', why) WHERE id = r.id AND status = 'queued';
      n_frs := n_frs + 1;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('message_queue', n_mq, 'sms_outbox', n_sms, 'recovery_email', n_frs);
END $$;

REVOKE ALL ON FUNCTION public.sales_outreach_sweep() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.outreach_suppressed(text,text) FROM PUBLIC, anon, authenticated;

-- Runs every 2 minutes as a backstop; lifecycle-tick and sms-outbox-release also call it right before sending.
SELECT cron.schedule('sales-outreach-sweep', '*/2 * * * *', $c$SELECT public.sales_outreach_sweep()$c$);
