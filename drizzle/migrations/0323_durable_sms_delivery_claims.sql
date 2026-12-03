CREATE TABLE public.transactional_sms_deliveries (
 delivery_key text PRIMARY KEY,
 state text NOT NULL CHECK (state IN ('sending','accepted','failed','uncertain')),
 claim_token uuid NOT NULL DEFAULT gen_random_uuid(),
 message_sid text,
 error_message text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.transactional_sms_deliveries TO service_role;
ALTER TABLE public.transactional_sms_deliveries ENABLE ROW LEVEL SECURITY;
INSERT INTO public.transactional_sms_deliveries(delivery_key,state,message_sid)
SELECT DISTINCT ON (payload_hash) payload_hash,'accepted','legacy-receipt' FROM public.integration_logs
WHERE source='twilio' AND event='sms.send' AND status='success' AND payload_hash IS NOT NULL
ORDER BY payload_hash,created_at DESC ON CONFLICT DO NOTHING;
CREATE FUNCTION public.claim_transactional_sms(_key text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.transactional_sms_deliveries; won boolean := false;
BEGIN
 INSERT INTO public.transactional_sms_deliveries(delivery_key,state) VALUES (_key,'sending') ON CONFLICT DO NOTHING RETURNING * INTO r;
 IF FOUND THEN won:=true;
 ELSE
 SELECT * INTO r FROM public.transactional_sms_deliveries WHERE delivery_key=_key FOR UPDATE;
 IF r.state='failed' THEN
 UPDATE public.transactional_sms_deliveries SET state='sending',claim_token=gen_random_uuid(),updated_at=now(),error_message=NULL WHERE delivery_key=_key RETURNING * INTO r;
 won:=true;
 END IF;
 END IF;
 RETURN jsonb_build_object('claimed',won,'state',r.state,'token',r.claim_token,'messageId',r.message_sid);
END; $$;
CREATE FUNCTION public.finish_transactional_sms(_key text,_token uuid,_state text,_message_id text DEFAULT NULL,_error text DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF _state NOT IN ('accepted','failed','uncertain') THEN RAISE EXCEPTION 'invalid state'; END IF;
 UPDATE public.transactional_sms_deliveries SET state=_state,message_sid=_message_id,error_message=left(_error,500),updated_at=now() WHERE delivery_key=_key AND claim_token=_token AND state='sending';
 RETURN FOUND;
END; $$;
REVOKE ALL ON FUNCTION public.claim_transactional_sms(text) FROM public,anon,authenticated;
REVOKE ALL ON FUNCTION public.finish_transactional_sms(text,uuid,text,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_transactional_sms(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_transactional_sms(text,uuid,text,text,text) TO service_role;