CREATE OR REPLACE FUNCTION public.member_move_policy(_start timestamptz,_target timestamptz) RETURNS text LANGUAGE plpgsql STABLE SET search_path=public AS $$ DECLARE d date:=(_start AT TIME ZONE 'America/New_York')::date; t date:=(_target AT TIME ZONE 'America/New_York')::date; BEGIN
 IF _start<now()+interval '24 hours' THEN RETURN 'used'; END IF;
 IF _target<=now() THEN RETURN 'past_date'; END IF;
 IF t=d THEN RETURN 'same_date'; END IF;
 IF extract(isodow FROM t)=7 THEN RETURN 'no_sunday'; END IF;
 IF _start>=now()+interval '48 hours' AND abs(t-d)>7 THEN RETURN 'outside_7_days'; END IF;
 IF _start<now()+interval '48 hours' AND date_trunc('week',d::timestamp)<>date_trunc('week',t::timestamp) THEN RETURN 'same_week_only'; END IF; RETURN 'free'; END $$;
REVOKE ALL ON FUNCTION public.member_move_policy(timestamptz,timestamptz) FROM PUBLIC,anon;GRANT EXECUTE ON FUNCTION public.member_move_policy(timestamptz,timestamptz) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.customer_move_visit(_visit uuid,_date date) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid();v public.visits;j public.jobber_visits;t record;newstart timestamptz;policy text;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'unauthorized';END IF;
 SELECT * INTO j FROM public.jobber_visits WHERE id=_visit AND user_id=uid AND deleted_at IS NULL AND status='scheduled';
 IF FOUND THEN
  newstart:=(_date+((j.start_at AT TIME ZONE 'America/New_York')::time)) AT TIME ZONE 'America/New_York';policy:=public.member_move_policy(j.start_at,newstart);IF policy NOT IN ('free','used') THEN RAISE EXCEPTION '%',policy;END IF;
  PERFORM public.call_edge_function('jobber-sync',jsonb_build_object('action','move_visit','mirror_id',j.id,'date',_date,'actor',uid));RETURN jsonb_build_object('ok',true,'pending',true,'counts_as_used',policy='used');
 END IF;
 SELECT * INTO v FROM public.visits WHERE id=_visit AND user_id=uid;
 IF NOT FOUND OR v.status::text<>'scheduled' OR public.subscription_jobber_owned(v.subscription_id) THEN RAISE EXCEPTION 'visit_not_movable';END IF;
 SELECT * INTO t FROM public.sched_window_times(v.service,v.window_key);newstart:=(_date::timestamp+make_interval(hours=>t.start_h)) AT TIME ZONE 'America/New_York';policy:=public.member_move_policy(v.scheduled_start,newstart);
 IF policy='used' THEN UPDATE public.visits SET status='skipped' WHERE id=v.id;RETURN jsonb_build_object('ok',true,'used',true);END IF;
 IF policy<>'free' THEN RAISE EXCEPTION '%',policy;END IF;
 IF NOT EXISTS(SELECT 1 FROM public.pro_day_claims c WHERE c.pro_user_id=v.assigned_pro_id AND c.service=v.service AND c.zip=v.zip AND c.weekday=public.sched_dow(_date) AND c.status='active') THEN RAISE EXCEPTION 'pro_not_working';END IF;
 IF public.sched_blocked(v.service,v.zip,_date) THEN RAISE EXCEPTION 'date_closed';END IF;
 PERFORM public.sched_move_visit(_visit,_date,v.window_key,'customer_request');RETURN jsonb_build_object('ok',true,'visit_date',_date);
END $$;
REVOKE ALL ON FUNCTION public.customer_move_visit(uuid,date) FROM PUBLIC,anon;GRANT EXECUTE ON FUNCTION public.customer_move_visit(uuid,date) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.admin_move_visit(_visit uuid,_date date,_window text,_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v public.visits;j public.jobber_visits;over boolean;
BEGIN
 PERFORM public.sched_require_admin();IF length(btrim(coalesce(_reason,'')))<3 THEN RAISE EXCEPTION 'reason_required';END IF;
 SELECT * INTO j FROM public.jobber_visits WHERE id=_visit AND deleted_at IS NULL AND status='scheduled';
 IF FOUND THEN PERFORM public.call_edge_function('jobber-sync',jsonb_build_object('action','move_visit','mirror_id',j.id,'date',_date,'actor',auth.uid(),'admin_override',true,'reason',_reason));RETURN jsonb_build_object('ok',true,'pending',true);END IF;
 SELECT * INTO v FROM public.visits WHERE id=_visit;IF NOT FOUND THEN RAISE EXCEPTION 'visit_not_found';END IF;
 IF _date<public.sched_launch_date() THEN RAISE EXCEPTION 'before_launch';END IF;
 over:=v.assigned_pro_id IS NOT NULL AND public.sched_booked(v.assigned_pro_id,_date,v.id)+coalesce(v.budget_hours,0)>public.sched_pro_cap(v.assigned_pro_id,_date)+0.0001;
 PERFORM set_config('tidy.capacity_override','on',true);PERFORM public.sched_move_visit(_visit,_date,coalesce(_window,v.window_key),'admin: '||_reason);PERFORM set_config('tidy.capacity_override','',true);
 INSERT INTO public.capacity_overrides(visit_id,reason,admin_id,details) VALUES(_visit,_reason,auth.uid(),jsonb_build_object('from',v.visit_date,'to',_date,'over_capacity',over));
 UPDATE public.reschedule_items SET status='resolved',resolved_at=now(),resolved_by=auth.uid(),resolution_note='Moved by admin: '||_reason WHERE visit_id=_visit AND status='open';RETURN jsonb_build_object('ok',true,'over_capacity',over);
END $$;
REVOKE ALL ON FUNCTION public.admin_move_visit(uuid,date,text,text) FROM PUBLIC,anon;GRANT EXECUTE ON FUNCTION public.admin_move_visit(uuid,date,text,text) TO authenticated,service_role;