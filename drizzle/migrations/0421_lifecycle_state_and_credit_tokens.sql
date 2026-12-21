DO $$ DECLARE d text; BEGIN SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE proname='lifecycle_dispatch_internal' AND pronamespace='public'::regnamespace;
d:=replace(d,E' IF _simulation_id IS NULL AND (NOT r.live OR r.live_since IS NULL OR _at<r.live_since) THEN\n  RETURN jsonb_build_object(''event_id'',eid,''messages'',''[]''::jsonb,''held'',coalesce(r.hold_reason,''not live''));\n END IF;','');
d:=replace(d,'FROM public.lifecycle_sequences s WHERE s.stage=next_stage AND s.active','FROM public.lifecycle_sequences s WHERE (_simulation_id IS NOT NULL OR (r.live AND _at>=r.live_since)) AND s.stage=next_stage AND s.active');
d:=replace(d,'FROM public.lifecycle_templates t WHERE t.key=ANY(r.templates)','FROM public.lifecycle_templates t WHERE (_simulation_id IS NOT NULL OR (r.live AND _at>=r.live_since)) AND t.key=ANY(r.templates)');
d:=replace(d,' INSERT INTO public.lifecycle_events(contact_id',$txt$ IF _event='REFERRAL_CREDIT' THEN tk:=tk||jsonb_build_object('amount',coalesce(tk->>'amount',public.lifecycle_money(coalesce((tk->>'credit_cents')::integer,5000)))); END IF;
 INSERT INTO public.lifecycle_events(contact_id$txt$);
EXECUTE d;
END $$;