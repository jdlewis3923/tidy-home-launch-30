-- Member expansion phase 2: third-service adoption in the metrics, and the retired visit-4 bundle offer switch.
INSERT INTO public.app_settings (key, value) VALUES ('growth_asks', '{"bundle_offer_enabled": false}'::jsonb) ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.member_expansion_metrics()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE out jsonb;
BEGIN
  IF NOT public.is_privileged_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
  WITH subs AS (
    SELECT s.*, EXISTS(SELECT 1 FROM invoices i WHERE i.subscription_id=s.id AND i.status::text='paid' AND i.amount_cents>0) AS has_paid
    FROM subscriptions s WHERE NOT coalesce(s.is_test,false) AND NOT coalesce(s.is_sample,false) AND s.user_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM contacts c WHERE c.user_id=s.user_id AND c.is_test)
  ), paying AS (SELECT *, coalesce(first_charge_at, created_at) AS started FROM subs WHERE first_charge_at IS NOT NULL OR has_paid),
  live AS (SELECT * FROM paying WHERE status::text='active' AND NOT coalesce(cancel_at_period_end,false) AND pause_collection IS NULL AND (paused_until IS NULL OR paused_until<=now())),
  homes AS (SELECT user_id, (SELECT sum(x.monthly_total_cents) FROM live x WHERE x.user_id=live.user_id) AS monthly, count(DISTINCT svc) AS services, bool_or(coalesce(billing_period,'monthly')='yearly') AS yearly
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
    'third_service_enrollments', (SELECT count(*) FROM won WHERE cardinality(services_before)=2),
    'paid_third_service_activations', (SELECT count(DISTINCT user_id) FROM added WHERE paid AND before_n=2),
    'by_service_added', jsonb_build_object(
      'second', (SELECT jsonb_build_object('incremental_mrr_cents',coalesce(sum(price),0),'contribution_margin_cents',coalesce(round(sum(price-pay)),0)) FROM added WHERE paid AND before_n=1),
      'third', (SELECT jsonb_build_object('incremental_mrr_cents',coalesce(sum(price),0),'contribution_margin_cents',coalesce(round(sum(price-pay)),0)) FROM added WHERE paid AND before_n=2)),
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
END $function$;
