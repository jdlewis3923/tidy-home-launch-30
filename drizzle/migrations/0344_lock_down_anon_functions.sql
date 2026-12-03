DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f' AND p.prosecdef AND p.proname IN ('active_founding_grant_for','admin_approve_launch_calendar','admin_bulk_rate_card_migration','admin_deep_clean_metrics','admin_deep_clean_minutes','admin_demand_report','admin_founding_override','admin_gift_cost_by_month','admin_jobber_route_households','admin_launch_proposal','admin_onboarding_tokens','admin_publish_scope','admin_signing_day_intake','admin_size_review_notify','car_wash_line','choose_free_addon','customer_assign_lawn_day','customer_waitlist_join','deep_clean_capacity_check','deep_clean_catalog_quote','deep_clean_photo_check','hiring_answer','hiring_answer_num','hiring_answer_text','hiring_fit_report','hiring_reopen','hiring_resolve_deadline','hiring_seed_slots','hiring_set_deadline','hiring_sprint_set','hiring_tick','lifecycle_set_stage','member_ops_tick','member_size_review_respond','my_founding','notify_member','pipeline_assert_admin','pipeline_is_test_pro','pro_custom_hours_state','pro_decline_first_right','pro_set_catchup_busy','pro_visit_extras','sched_active_pro_count','sched_cleaning_seq_ok','sched_custom_hours_allowed','sched_demand_items','sched_first_right_open','sched_item_load','sched_lawn_day_pick','schedule_car_wash_jobs','signing_day_activate_ready','signing_day_allocate_number','subscription_jobber_owned','subscription_service_count','sync_member_entitlements')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', r.sig);
  END LOOP;
  FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f' AND p.prorettype = 'trigger'::regtype
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', r.sig);
  END LOOP;
  FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f'
      AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) c WHERE c LIKE 'search_path=%')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, extensions', r.sig);
  END LOOP;
END $$;