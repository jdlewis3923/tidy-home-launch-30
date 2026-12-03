ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS is_sample boolean NOT NULL DEFAULT false;
DO $fix$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.lifecycle_capture_trigger()'::regprocedure);
 d:=replace(d,'NEW.credited_at IS NOT NULL', '(n->>''credited_at'') IS NOT NULL');
 d:=replace(d,'OLD.credited_at IS NULL', '(o->>''credited_at'') IS NULL');
 -- Nested table branch keeps test-plan cancellations quiet without touching other lifecycle events.
 d:=replace(d, 'ELSIF TG_TABLE_NAME=''subscriptions'' AND TG_OP=''UPDATE'' THEN', 'ELSIF TG_TABLE_NAME=''subscriptions'' AND TG_OP=''UPDATE'' THEN
  IF coalesce((n->>''is_test'')::boolean,false) OR coalesce((n->>''is_sample'')::boolean,false) THEN RETURN NEW; END IF;');
 EXECUTE d;
 d:=pg_get_functiondef('public.pipeline_block_uninsured_assignment()'::regprocedure);
 d:=replace(d,'coalesce(NEW.is_sample,false)', 'coalesce((to_jsonb(NEW)->>''is_sample'')::boolean,false)');
 -- The first compound expression is also evaluated on pro_service_assignments.
 d:=replace(d,'a.contractor_id=NEW.assigned_pro_id', 'a.contractor_id=nullif(to_jsonb(NEW)->>''assigned_pro_id'','''')::uuid');
 EXECUTE d;
END $fix$;
-- Test cancellations must not trigger external sync or member scheduling prompts.
DO $quiet$
DECLARE f text; d text;
BEGIN
 FOREACH f IN ARRAY ARRAY['subscriptions_jobber_push','sched_subscription_prompt','subscriptions_car_wash_purchase_notice'] LOOP
  d:=pg_get_functiondef(to_regprocedure('public.'||f||'()'));
  IF position('owner_test_quiet_guard' in d)=0 THEN
   d:=regexp_replace(d,'\mBEGIN\M','BEGIN
  -- owner_test_quiet_guard
  IF coalesce((to_jsonb(NEW)->>''is_test'')::boolean,false) OR coalesce((to_jsonb(NEW)->>''is_sample'')::boolean,false) THEN RETURN NEW; END IF;', 'i');
   EXECUTE d;
  END IF;
 END LOOP;
END $quiet$;