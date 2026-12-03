INSERT INTO public.transactional_sms_deliveries(delivery_key,state,message_sid)
SELECT DISTINCT ON (split_part(idempotency_key,':',1)||':'||split_part(idempotency_key,':',2))
 encode(extensions.digest(split_part(idempotency_key,':',1)||':'||split_part(idempotency_key,':',2),'sha256'),'hex'), 'accepted', twilio_sid
FROM public.sms_outbox WHERE idempotency_key ~ '^reservation_(confirm|convert):' AND twilio_sid IS NOT NULL
ORDER BY split_part(idempotency_key,':',1)||':'||split_part(idempotency_key,':',2),created_at DESC
ON CONFLICT (delivery_key) DO NOTHING;
INSERT INTO public.transactional_email_deliveries(delivery_key,recipient,state,provider_message_id,accepted_at)
SELECT DISTINCT ON (split_part(delivery_key,':',1)||':'||split_part(delivery_key,':',2)||':'||split_part(delivery_key,':',3))
 split_part(delivery_key,':',1)||':'||split_part(delivery_key,':',2)||':'||split_part(delivery_key,':',3),recipient,state,provider_message_id,accepted_at
FROM public.transactional_email_deliveries WHERE delivery_key LIKE 'reservation-convert:%' AND state IN ('accepted','uncertain','sending')
ORDER BY split_part(delivery_key,':',1)||':'||split_part(delivery_key,':',2)||':'||split_part(delivery_key,':',3), CASE WHEN state='accepted' THEN 0 ELSE 1 END,created_at
ON CONFLICT (delivery_key) DO NOTHING;