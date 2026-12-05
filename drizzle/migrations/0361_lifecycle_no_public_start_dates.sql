DO $mig$
DECLARE src text;
BEGIN
  src := pg_get_functiondef('public.lifecycle_capture_trigger'::regproc);
  IF position('start_date_public' in src) = 0 THEN
    src := replace(src, E'  tk:=coalesce(tk,''{}'')||jsonb_build_object(''founding_number''',
      E'  IF NOT coalesce((SELECT start_date_public FROM launch_config WHERE scope=''global''),false) THEN tk:=''{}''::jsonb; END IF;\n  tk:=coalesce(tk,''{}'')||jsonb_build_object(''founding_number''');
    IF position('start_date_public' in src) = 0 THEN RAISE EXCEPTION 'capture trigger patch did not apply'; END IF;
    EXECUTE src;
  END IF;
  SELECT pg_get_functiondef(p.oid) INTO src FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='lifecycle_daily_events';
  IF position('start_date_public' in src) = 0 THEN
    src := replace(src, E'jsonb_build_object(''convert_date'',cfg.conversion_date,''launch'',cfg.first_visit_date)',
      E'CASE WHEN coalesce((SELECT start_date_public FROM launch_config WHERE scope=''global''),false) THEN jsonb_build_object(''convert_date'',cfg.conversion_date,''launch'',cfg.first_visit_date) ELSE ''{}''::jsonb END');
    IF position('start_date_public' in src) = 0 THEN RAISE EXCEPTION 'daily events patch did not apply'; END IF;
    EXECUTE src;
  END IF;
END $mig$;

UPDATE public.lifecycle_templates SET body_en='You''re Founding Home #{founding_number} in {zip_name}. Your rate is locked for life. Service begins this December. We''ll confirm your exact first visit date and time before you''re ever charged.', body_es='Eres Founding Home #{founding_number} en {zip_name}. Tu tarifa queda fija de por vida. El servicio comienza este diciembre. Confirmaremos la fecha exacta de su primera visita antes de cualquier cobro.', updated_at=now() WHERE key='reserved_sms0';
UPDATE public.lifecycle_templates SET body_en='Heads up: we''ll confirm your Founding Home''s exact first visit date and time soon, before you''re ever charged.', body_es='Un aviso: pronto confirmaremos la fecha exacta de la primera visita de su Founding Home, antes de cualquier cobro.', updated_at=now() WHERE key='reserved_sms_convert3';
UPDATE public.lifecycle_templates SET body_en='<h1>Almost go time!</h1><p>Service begins this December. We''ll confirm your exact first visit date and time before you''re ever charged.</p>', body_es='<h1>¡Ya casi empezamos!</h1><p>El servicio comienza este diciembre. Confirmaremos la fecha exacta de su primera visita antes de cualquier cobro.</p>', updated_at=now(), subject_en='Your first visit is almost here', subject_es='Su primera visita se acerca' WHERE key='reserved_email_convert3';
UPDATE public.lifecycle_templates SET body_en='You''re in! Your {plan} plan is confirmed. We''ll confirm your exact first visit date and time with you. We''ll handle the rest — you just enjoy the extra time.', body_es='Todo listo. Tu plan {plan} está confirmado. Te confirmaremos la fecha y hora exactas de tu primera visita. Nosotros nos encargamos del resto; tú solo disfruta del tiempo libre.', updated_at=now() WHERE key='welcome_email0';
UPDATE public.lifecycle_templates SET body_en='Welcome to Tidy, {first}! Your {plan} plan is all set — we''ll confirm your exact first visit date and time. Questions? Just reply here. — Team Tidy', body_es='Te damos la bienvenida a Tidy, {first}. Tu plan {plan} ya está listo — te confirmaremos la fecha y hora exactas de tu primera visita. ¿Preguntas? Solo responde a este mensaje. — Team Tidy', updated_at=now() WHERE key='welcome_sms0';
UPDATE public.lifecycle_templates SET body_en='<h1>Welcome, Founding Home #{founding_number}!</h1><p>You''re officially part of {zip_name}''s first Tidy homes. Your rate is locked for life. Service begins this December. We''ll confirm your exact first visit date and time before you''re ever charged.</p>', body_es='<h1>¡Bienvenido, Founding Home #{founding_number}!</h1><p>Ya eres oficialmente parte de las primeras casas Tidy de {zip_name}. Tu tarifa queda fija de por vida. El servicio comienza este diciembre. Confirmaremos la fecha exacta de su primera visita antes de cualquier cobro.</p>', updated_at=now() WHERE key='reserved_email0';