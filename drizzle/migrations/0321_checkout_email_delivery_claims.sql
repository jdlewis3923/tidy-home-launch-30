CREATE TABLE public.transactional_email_deliveries (
 delivery_key text PRIMARY KEY,
 recipient text NOT NULL,
 state text NOT NULL DEFAULT 'sending' CHECK (state IN ('sending','accepted','failed','uncertain')),
 claim_token uuid NOT NULL DEFAULT gen_random_uuid(),
 attempts integer NOT NULL DEFAULT 1,
 provider_message_id text,
 error_message text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 accepted_at timestamptz
);
GRANT ALL ON public.transactional_email_deliveries TO service_role;
REVOKE ALL ON public.transactional_email_deliveries FROM anon, authenticated;
ALTER TABLE public.transactional_email_deliveries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trusted server manages email deliveries" ON public.transactional_email_deliveries FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE FUNCTION public.claim_transactional_email(_key text, _recipient text) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE d public.transactional_email_deliveries; acquired boolean := false;
BEGIN
 IF length(_key)<8 OR length(_key)>1024 OR position('@' in _recipient)=0 THEN RAISE EXCEPTION 'invalid delivery identity'; END IF;
 INSERT INTO public.transactional_email_deliveries(delivery_key,recipient) VALUES (_key,lower(trim(_recipient))) ON CONFLICT DO NOTHING RETURNING * INTO d;
 IF FOUND THEN acquired:=true;
 ELSE
  SELECT * INTO d FROM public.transactional_email_deliveries WHERE delivery_key=_key FOR UPDATE;
  IF d.recipient<>lower(trim(_recipient)) THEN RAISE EXCEPTION 'delivery recipient mismatch'; END IF;
  IF d.state='failed' THEN
   UPDATE public.transactional_email_deliveries SET state='sending',claim_token=gen_random_uuid(),attempts=attempts+1,error_message=NULL,updated_at=now() WHERE delivery_key=_key RETURNING * INTO d;
   acquired:=true;
  END IF;
 END IF;
 RETURN jsonb_build_object('claimed',acquired,'state',d.state,'token',d.claim_token,'messageId',d.provider_message_id);
END $$;
CREATE FUNCTION public.finish_transactional_email(_key text, _token uuid, _state text, _message_id text DEFAULT NULL, _error text DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
BEGIN
 IF _state NOT IN ('accepted','failed','uncertain') OR (_state='accepted' AND coalesce(length(_message_id),0)=0) THEN RAISE EXCEPTION 'invalid delivery outcome'; END IF;
 UPDATE public.transactional_email_deliveries SET state=_state,provider_message_id=_message_id,error_message=left(_error,500),updated_at=now(),accepted_at=CASE WHEN _state='accepted' THEN now() ELSE NULL END WHERE delivery_key=_key AND claim_token=_token AND state='sending';
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.claim_transactional_email(text,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.finish_transactional_email(text,uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_transactional_email(text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_transactional_email(text,uuid,text,text,text) TO service_role;
INSERT INTO public.transactional_email_deliveries(delivery_key,recipient,state,provider_message_id,accepted_at)
 SELECT 'reservation-confirm:'||r.id||':'||lower(trim(r.email)),lower(trim(r.email)),'accepted',l.brevo_message_id,l.triggered_at
 FROM public.reservations r JOIN LATERAL (SELECT brevo_message_id,triggered_at FROM public.email_send_log WHERE lower(trim(recipient))=lower(trim(r.email)) AND template_name IN ('founding-reservation-confirm','reservation-confirm') AND triggered_by='reservation-submit' AND status='sent' AND brevo_message_id IS NOT NULL AND triggered_at>=r.created_at ORDER BY triggered_at DESC LIMIT 1) l ON true ON CONFLICT DO NOTHING;
INSERT INTO public.transactional_email_deliveries(delivery_key,recipient,state,provider_message_id,accepted_at)
 SELECT 'reservation-convert:'||r.id||':'||lower(trim(r.email))||':'||r.assigned_day||':'||r.assigned_window||':'||r.assigned_pro_first_name,lower(trim(r.email)),'accepted',l.brevo_message_id,l.triggered_at
 FROM public.reservations r JOIN LATERAL (SELECT brevo_message_id,triggered_at FROM public.email_send_log WHERE lower(trim(recipient))=lower(trim(r.email)) AND template_name='reservation-convert' AND triggered_by='reservation-admin' AND status='sent' AND brevo_message_id IS NOT NULL AND triggered_at>=r.created_at ORDER BY triggered_at DESC LIMIT 1) l ON true WHERE r.status='invited' AND r.assigned_day IS NOT NULL AND r.assigned_window IS NOT NULL AND r.assigned_pro_first_name IS NOT NULL ON CONFLICT DO NOTHING;