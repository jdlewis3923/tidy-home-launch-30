CREATE OR REPLACE FUNCTION public.contractor_visit_pay_cents(_service text, _size smallint, _cadence text, _tier text DEFAULT NULL::text, _surcharge boolean DEFAULT false, _visit_kind text DEFAULT NULL::text)
 RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public'
AS $function$ DECLARE base integer; BEGIN IF _service='cleaning' THEN base:=CASE _size WHEN 1 THEN 5600 WHEN 2 THEN 7600 WHEN 3 THEN 11200 WHEN 4 THEN 17000 WHEN 5 THEN 23800 END; ELSIF _service='lawn' THEN base:=CASE _size WHEN 1 THEN 1800 WHEN 2 THEN 2600 WHEN 3 THEN 4000 END; ELSIF _service='detailing' THEN base:=CASE _size WHEN 1 THEN CASE WHEN _visit_kind = 'full_detail' THEN 10000 ELSE 2200 END WHEN 2 THEN CASE WHEN _visit_kind = 'full_detail' THEN 11500 ELSE 2600 END WHEN 3 THEN CASE WHEN _visit_kind = 'full_detail' THEN 16000 ELSE 3400 END END; END IF; IF _tier='tier_2_pro_partner' THEN base:=(round(base::numeric/100*1.1)*100)::integer; END IF; RETURN base; END $function$;

DO $$
DECLARE def text; newdef text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='schedule_car_wash_jobs';
  newdef := replace(def, 'pay := CASE cw.size WHEN 1 THEN 1600 WHEN 2 THEN 2000 ELSE 2600 END;', 'pay := public.contractor_visit_pay_cents(''detailing'', cw.size::smallint, ''monthly'', NULL, false, ''maintenance_wash'');');
  IF newdef = def THEN RAISE EXCEPTION 'schedule_car_wash_jobs pay line not found'; END IF;
  EXECUTE newdef;
END $$;

-- Re-snapshot only open, unpaid car visits (detailing + car wash add-on jobs).
UPDATE public.visits v SET contractor_pay_cents = x.newpay,
  visit_pay_cents = CASE WHEN v.visit_pay_cents IS NULL OR v.visit_pay_cents = v.contractor_pay_cents THEN x.newpay ELSE v.visit_pay_cents END
FROM (
  SELECT v2.id, public.contractor_visit_pay_cents('detailing', coalesce(v2.size_tier,1)::smallint, 'monthly',
           CASE WHEN v2.contractor_pay_cents = (round(o.old::numeric/100*1.1)*100)::int THEN 'tier_2_pro_partner' END, false,
           CASE WHEN v2.visit_kind='full_detail' THEN 'full_detail' ELSE 'maintenance_wash' END) newpay
  FROM public.visits v2
  CROSS JOIN LATERAL (SELECT CASE coalesce(v2.size_tier,1) WHEN 1 THEN CASE WHEN v2.visit_kind='full_detail' THEN 7800 ELSE 1600 END WHEN 2 THEN CASE WHEN v2.visit_kind='full_detail' THEN 8800 ELSE 2000 END ELSE CASE WHEN v2.visit_kind='full_detail' THEN 11500 ELSE 2600 END END old) o
  WHERE (v2.service::text='detailing' OR v2.visit_kind='car_wash')
    AND v2.status::text IN ('scheduled','on_the_way','in_progress','blocked')
    AND v2.completed_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.cleaning_pay_lines l WHERE l.visit_id=v2.id)
) x WHERE x.id=v.id;

UPDATE public.candidate_faq SET
  a_en = replace(a_en, 'Car care $16 / $20 / $26 per wash and $78 / $88 / $115 per full detail', 'Car care $22 / $26 / $34 per wash and $100 / $115 / $160 per full detail'),
  a_es = replace(a_es, 'Cuidado de autos $16 / $20 / $26 por lavado y $78 / $88 / $115 por detalle completo', 'Cuidado de autos $22 / $26 / $34 por lavado y $100 / $115 / $160 por detalle completo'),
  updated_at = now()
WHERE a_en LIKE '%$16 / $20 / $26 per wash%';

UPDATE public.job_listing_templates SET body = replace(replace(body,
  '• Maintenance wash: $16 sedan · $20 SUV · $26 truck / 3-row / van. Full detail: $78 · $88 · $115.',
  '• Maintenance wash: $22 sedan · $26 SUV · $34 truck / 3-row / van. Full detail: $100 · $115 · $160.'),
  '• Each car member is about $75 a month to you. A full route (55–60 members) is roughly $4,100–$4,500 a month.',
  '• Each car member is about $97 a month to you. A full route (55–60 members) is roughly $5,300–$5,800 a month.'),
  updated_at = now()
WHERE service::text = 'car_care';

UPDATE public.contract_templates SET body = replace(replace(replace(body,
  'Sedan / coupe | $16 | $78', 'Sedan / coupe | $22 | $100'),
  'SUV / crossover | $20 | $88', 'SUV / crossover | $26 | $115'),
  'Truck / 3-row / van | $26 | $115', 'Truck / 3-row / van | $34 | $160')
WHERE id = '6f98c5fd-20e1-42d2-8319-4cb7d725db5c';

UPDATE public.company_documents SET searchable_text = replace(searchable_text, 'car wash $16/$20/$26 and full detail $78/$88/$115', 'car wash $22/$26/$34 and full detail $100/$115/$160')
WHERE searchable_text LIKE '%car wash $16/$20/$26%';