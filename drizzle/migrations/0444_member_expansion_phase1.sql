-- Member expansion, phase 1 (owner brief Dec 30 2026). Everything ships switched off.
INSERT INTO public.app_settings(key,value) VALUES ('member_expansion','{"promo_enabled": false, "first_visit_v2_enabled": false, "monthly_gift_enabled": false}'::jsonb) ON CONFLICT (key) DO NOTHING;

-- Promotional-text consent is its own kind; nothing collects it yet, and the 'sms' kind never stands in for it.
ALTER TABLE public.user_consents DROP CONSTRAINT user_consents_kind_check;
ALTER TABLE public.user_consents ADD CONSTRAINT user_consents_kind_check CHECK (kind IN ('terms','sms','photo_sharing','sms_marketing'));

-- One row per member per step: the once-ever claim (whatever the channel), the tracked link and the offer made.
CREATE TABLE public.member_expansion_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  step text NOT NULL CHECK (step IN ('first_visit','day5','day16','day30') OR step ~ '^gift:\d{4}-\d{2}$'),
  channel text NOT NULL CHECK (channel IN ('email','sms')),
  event_id uuid REFERENCES public.lifecycle_events(id) ON DELETE SET NULL,
  offered_service text,
  offered_price_cents integer,
  services_before text[] NOT NULL DEFAULT '{}',
  monthly_before_cents integer,
  clicks integer NOT NULL DEFAULT 0,
  clicked_at timestamptz,
  replied_at timestamptz,
  converted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, step)
);
CREATE INDEX member_expansion_log_event_idx ON public.member_expansion_log(event_id);
GRANT SELECT ON public.member_expansion_log TO authenticated;
GRANT ALL ON public.member_expansion_log TO service_role;
ALTER TABLE public.member_expansion_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read member expansion" ON public.member_expansion_log FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));

INSERT INTO public.lifecycle_templates(key,channel,subject_en,subject_es,body_en,body_es,es_reviewed,active) VALUES
  ('expansion_first_visit_email','email','Welcome to having Tidy.','Te damos la bienvenida a Tidy.','<h1>Your time is yours again.</h1><p>Thank you for welcoming Tidy into your home. Your first visit is complete, and your recurring service is set up.</p><p>You can manage your membership, upcoming visits and preferences directly from your Tidy account.</p><p>If anything wasn''t quite right, we''re here to help. We''re glad to be part of your home.</p><p><a href="{rating_link}">How did we do?</a></p><p><a href="{link}">View my membership</a></p>','<h1>Tu tiempo vuelve a ser tuyo.</h1><p>Gracias por abrirnos las puertas de tu hogar. Tu primera visita se ha completado y tu servicio recurrente está configurado.</p><p>Puedes administrar tu membresía, próximas visitas y preferencias directamente desde tu cuenta Tidy.</p><p>Si algo no quedó como esperabas, estamos aquí para ayudarte. Nos alegra formar parte de tu hogar.</p><p><a href="{rating_link}">¿Cómo lo hicimos?</a></p><p><a href="{link}">Ver mi membresía</a></p>',true,false),
  ('expansion_day5_email','email','Your next service comes with a monthly gift.','Tu próximo servicio viene con un regalo mensual.','<h1>One more thing off your list.</h1><p>You already have Tidy taking care of your {current}. Why stop there?</p><p>Add {recommended} to your membership and choose a complimentary premium add-on every month.</p><p>From {gift_example} to other thoughtful extras, it''s our way of making your membership even more rewarding.</p>{third_line}<p>One membership. More taken care of.</p><p><a href="{link}">{cta_label}</a></p>','<h1>Una preocupación menos.</h1><p>Ya cuentas con Tidy para {current_activity}. ¿Por qué no disfrutar de un poco más?</p><p>Agrega {recommended} a tu membresía y elige un extra premium sin costo cada mes.</p><p>Desde {gift_example} hasta otros servicios adicionales, queremos que disfrutes aún más de tu membresía.</p>{third_line}<p>Una sola membresía. Más tranquilidad.</p><p><a href="{link}">{cta_label}</a></p>',true,false),
  ('expansion_day16_email','email','Changing providers doesn''t have to be complicated.','Cambiar de proveedor puede ser muy sencillo.','<h1>One less company to coordinate.</h1><p>Already have someone taking care of your {area}? We''ll help make the transition simple.</p><p>Keep your current provider until your first Tidy visit is confirmed.</p><p>Your additional service joins your existing membership at your next monthly renewal, with one account, one bill and one customer care team.</p><p>Plus, enjoy your complimentary monthly premium add-on.</p>{third_line}<p><a href="{link}">{cta_label}</a></p>','<h1>Una compañía menos con la que coordinar.</h1><p>¿Ya tienes a alguien que se encarga de {switch_activity}? Te ayudamos a hacer el cambio fácilmente.</p><p>No necesitas cancelar tu servicio actual hasta que confirmemos tu primera visita con Tidy.</p><p>Tu servicio se integra a tu membresía en la próxima renovación mensual, con una sola cuenta, un solo cobro y un mismo equipo de atención.</p><p>Además, disfruta de tu extra premium sin costo cada mes.</p>{third_line}<p><a href="{link}">{cta_label}</a></p>',true,false),
  ('expansion_day30_email','email','More of your home. Less on your plate.','Más tiempo para lo que de verdad importa.','<h1>You live here. You don''t work here.</h1><p>Your home deserves a team of its own. With {current} and {recommended} together, there''s one less household responsibility competing for your time.</p>{price_block}{third_line}<p>More time for the things that matter.</p><p><a href="{link}">{cta_label}</a></p>','<h1>Tu casa es para vivirla. No para trabajarla.</h1><p>Tu hogar merece su propio equipo. Con {current} y {recommended} en una sola membresía, tienes una responsabilidad menos de la cual preocuparte.</p>{price_block}{third_line}<p>Más tiempo para lo que realmente importa.</p><p><a href="{link}">{cta_label}</a></p>',true,false),
  ('expansion_gift_email','email','Your Tidy gift is ready.','Tu regalo de Tidy está listo.','<h1>A little extra. On us.</h1><p>Having more of your home taken care of comes with its perks.</p><p>Your {gift_phrase} for this month {is_are} ready to enjoy.</p><p>Choose what you''d like from your eligible extras directly in your Tidy account.</p><p><a href="{link}">Choose my gift</a></p>','<h1>Un detalle extra, de nuestra parte.</h1><p>Disfrutar de más servicios con Tidy tiene sus beneficios.</p><p>Ya puedes elegir {gift_phrase} de este mes.</p><p>Escoge los extras disponibles que más te gusten directamente desde tu cuenta Tidy.</p><p><a href="{link}">Elegir mi regalo</a></p>',true,false),
  ('expansion_day5_text','sms',NULL,NULL,'One more thing off your list. Add {recommended} to your Tidy membership and choose a complimentary premium add-on every month. See your price: {link} — Tidy Customer Care','Una preocupación menos. Agrega {recommended} a tu membresía Tidy y elige un extra premium sin costo cada mes. Mira tu precio: {link} — Tidy Customer Care',true,false),
  ('expansion_day16_text','sms',NULL,NULL,'Already have a {provider}? We''ll help coordinate the switch. Keep your current provider until your Tidy start date is confirmed. Explore your combined membership: {link} — Tidy Customer Care','¿Ya tienes {provider}? Te ayudamos a coordinar el cambio. No canceles tu servicio actual hasta que confirmemos tu fecha de inicio con Tidy. Mira tu membresía combinada: {link} — Tidy Customer Care',true,false),
  ('expansion_day30_text','sms',NULL,NULL,'More of your home. Less on your plate. Combine {current} and {recommended} for {total}/mo, plus a complimentary premium add-on every month. {link} — Tidy Customer Care','Más tiempo para lo que de verdad importa. Combina {current} y {recommended} por {total} al mes, más un extra premium sin costo cada mes. {link} — Tidy Customer Care',true,false);

INSERT INTO public.lifecycle_event_rules(event,label_en,label_es,templates,marketing,live,urgent,go_live,hold_reason) VALUES
  ('EXPANSION_DAY5','Expansion day 5 email','Correo de expansión, día 5',ARRAY['expansion_day5_email'],true,false,false,false,'Member expansion: off until the owner turns it on'),
  ('EXPANSION_DAY16','Expansion day 16 email','Correo de expansión, día 16',ARRAY['expansion_day16_email'],true,false,false,false,'Member expansion: off until the owner turns it on'),
  ('EXPANSION_DAY30','Expansion day 30 email','Correo de expansión, día 30',ARRAY['expansion_day30_email'],true,false,false,false,'Member expansion: off until the owner turns it on'),
  ('EXPANSION_DAY5_SMS','Expansion day 5 text (promotional consent only)','Texto de expansión, día 5',ARRAY['expansion_day5_text'],true,false,false,false,'Member expansion: off until the owner turns it on'),
  ('EXPANSION_DAY16_SMS','Expansion day 16 text (promotional consent only)','Texto de expansión, día 16',ARRAY['expansion_day16_text'],true,false,false,false,'Member expansion: off until the owner turns it on'),
  ('EXPANSION_DAY30_SMS','Expansion day 30 text (promotional consent only)','Texto de expansión, día 30',ARRAY['expansion_day30_text'],true,false,false,false,'Member expansion: off until the owner turns it on'),
  ('EXPANSION_GIFT','Monthly gift ready','Regalo mensual listo',ARRAY['expansion_gift_email'],true,false,false,false,'Member expansion: off until the owner turns it on');

CREATE FUNCTION public.member_expansion_metrics()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE out jsonb;
BEGIN
  IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
  WITH subs AS (
    SELECT s.*, EXISTS(SELECT 1 FROM invoices i WHERE i.subscription_id=s.id AND i.status::text='paid' AND i.amount_cents>0) AS has_paid
    FROM subscriptions s WHERE NOT coalesce(s.is_test,false) AND NOT coalesce(s.is_sample,false) AND s.user_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM contacts c WHERE c.user_id=s.user_id AND c.is_test)
  ), paying AS (SELECT *, coalesce(first_charge_at, created_at) AS started FROM subs WHERE first_charge_at IS NOT NULL OR has_paid),
  live AS (SELECT * FROM paying WHERE status::text='active' AND NOT coalesce(cancel_at_period_end,false) AND pause_collection IS NULL AND (paused_until IS NULL OR paused_until<=now())),
  homes AS (SELECT user_id, sum(monthly_total_cents) AS monthly, count(DISTINCT svc) AS services, bool_or(coalesce(billing_period,'monthly')='yearly') AS yearly
            FROM live LEFT JOIN LATERAL unnest(services::text[]) svc ON true GROUP BY user_id),
  single AS (SELECT h.user_id FROM homes h WHERE h.services=1 AND NOT h.yearly
      AND NOT EXISTS (SELECT 1 FROM visit_ratings r WHERE r.user_id=h.user_id AND (coalesce(r.stars,r.rating)<=3 OR (r.needs_followup AND r.resolved_at IS NULL)))
      AND NOT EXISTS (SELECT 1 FROM map_issues m WHERE m.member_id=h.user_id AND coalesce(m.status,'open') NOT IN ('resolved','closed','done'))
      AND NOT EXISTS (SELECT 1 FROM contacts c WHERE c.user_id=h.user_id AND (c.email_marketing=false OR c.email_suppressed OR c.sms_stopped))
      AND (EXISTS (SELECT 1 FROM jobber_visits v WHERE v.user_id=h.user_id AND v.status='complete' AND v.deleted_at IS NULL AND NOT coalesce(v.is_test,false))
        OR EXISTS (SELECT 1 FROM visits v WHERE v.user_id=h.user_id AND v.status::text='complete' AND NOT coalesce(v.is_sample,false) AND NOT coalesce(v.is_redo,false)))),
  journey AS (SELECT l.*, (SELECT q.status FROM message_queue q WHERE q.event_id=l.event_id LIMIT 1) AS mail FROM member_expansion_log l
      WHERE EXISTS (SELECT 1 FROM subs s WHERE s.user_id=l.user_id)),
  steps AS (SELECT split_part(step,':',1) AS step, count(*) FILTER (WHERE mail='sent' OR step='first_visit') AS sent, count(*) FILTER (WHERE clicked_at IS NOT NULL) AS clicked, sum(clicks) AS clicks, count(*) FILTER (WHERE replied_at IS NOT NULL) AS replies FROM journey GROUP BY 1),
  won AS (SELECT DISTINCT ON (user_id) * FROM journey WHERE converted_at IS NOT NULL ORDER BY user_id, converted_at),
  added AS (SELECT w.user_id, cardinality(w.services_before) AS before_n, (l.line->>'monthly_cents')::int AS price,
      -- Contractor pay is the database copy of the pricing canon, at real visits a month (weekly cleaning includes its 4 deep cleans a year).
      coalesce(contractor_visit_pay_cents(l.line->>'service',(l.line->>'size_tier')::smallint,l.line->>'cadence'),0)
        * CASE WHEN l.line->>'service'='detailing' THEN 2 WHEN l.line->>'cadence'='weekly' THEN (52+CASE WHEN l.line->>'service'='cleaning' THEN 4 ELSE 0 END)/12.0 WHEN l.line->>'cadence'='biweekly' THEN 26/12.0 ELSE 1 END AS pay,
      EXISTS (SELECT 1 FROM invoices i WHERE i.user_id=w.user_id AND i.status::text='paid' AND coalesce(i.paid_at,i.created_at)>w.created_at AND i.amount_cents>coalesce(w.monthly_before_cents,0)) AS paid
      FROM won w JOIN live s ON s.user_id=w.user_id CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.plan_lines)='array' THEN s.plan_lines ELSE '[]'::jsonb END) l(line)
      WHERE NOT (l.line->>'service' = ANY(w.services_before))),
  gifts AS (SELECT e.* FROM addon_entitlements e WHERE e.type='bundle_monthly' AND EXISTS (SELECT 1 FROM subs s WHERE s.user_id=e.member_id)),
  collected AS (SELECT i.user_id, sum(i.amount_cents) AS cents FROM invoices i WHERE i.status::text='paid' AND i.user_id IN (SELECT user_id FROM paying) GROUP BY 1),
  starts AS (SELECT user_id, min(started) AS started, CASE WHEN bool_or(status::text<>'canceled') THEN NULL ELSE max(coalesce(canceled_at,updated_at)) END AS ended FROM paying GROUP BY 1)
  SELECT jsonb_build_object(
    'generated_at', now(),
    'switches', (SELECT value FROM app_settings WHERE key='member_expansion'),
    'eligible_single_service_members', (SELECT count(*) FROM single),
    'steps', coalesce((SELECT jsonb_object_agg(step, jsonb_build_object('sent',sent,'members_clicked',clicked,'clicks',clicks,'replies',replies)) FROM steps),'{}'::jsonb),
    'clicks', coalesce((SELECT sum(clicks) FROM journey),0),
    'service_enrollments', (SELECT count(*) FROM won),
    'second_service_enrollments', (SELECT count(*) FROM won WHERE cardinality(services_before)=1),
    'paid_second_service_activations', (SELECT count(DISTINCT user_id) FROM added WHERE paid AND before_n=1),
    'incremental_mrr_cents', coalesce((SELECT sum(price) FROM added WHERE paid),0),
    'incremental_contribution_margin_cents', coalesce((SELECT round(sum(price-pay)) FROM added WHERE paid),0),
    'gift_redemptions', (SELECT count(*) FROM gifts WHERE status='redeemed'),
    'gift_cost_cents', coalesce((SELECT sum(contractor_pay_cents) FROM gifts WHERE status='redeemed'),0),
    'retention', (SELECT jsonb_object_agg(d||'_day', (SELECT jsonb_build_object('members',count(*),'kept',count(*) FILTER (WHERE ended IS NULL OR ended>=started+make_interval(days=>d)),
        'rate', round(100.0*count(*) FILTER (WHERE ended IS NULL OR ended>=started+make_interval(days=>d))/nullif(count(*),0),1)) FROM starts WHERE started<=now()-make_interval(days=>d))) FROM unnest(ARRAY[30,60,90]) d),
    'monthly_revenue_per_household_cents', (SELECT round(avg(monthly)) FROM homes),
    'collected_per_household_cents', (SELECT round(avg(cents)) FROM collected)
  ) INTO out;
  RETURN out;
END $$;
REVOKE ALL ON FUNCTION public.member_expansion_metrics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_expansion_metrics() TO authenticated, service_role;
