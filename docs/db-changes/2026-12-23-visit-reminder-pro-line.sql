-- REFERENCE ONLY (applied directly with query_database on 2026-12-23). NOT a migration.
-- Day-before visit reminder now names the assigned Pro and links their verified ID (owner-approved).
-- New function public.visit_reminder_pro_line(_visit uuid) returns ' Your Tidy Pro is <first>. See their verified ID: jointidy.co/verify/<token>'
-- (Spanish when the member's language is es; link only when badge_status='active'; '' when no Pro assigned).
-- public.lifecycle_daily_events now passes token 'pro_line' (visits) and '' (Jobber visits) to VISIT_REMINDER.
-- lifecycle_templates visit_reminder_sms / visit_reminder_email bodies include {pro_line}.

-- Also 2026-12-23: public.sched_window_times lawn window changed from 8–18 'Done by 6:00 PM' to 8–17 'Done by 5:00 PM'
-- (Village of Pinecrest commercial landscaping hours 8 AM–5 PM). No lawn visits were scheduled at the time.
