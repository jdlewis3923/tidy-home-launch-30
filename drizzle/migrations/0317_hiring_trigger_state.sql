CREATE TABLE public.hiring_trigger_state (
  key text PRIMARY KEY,
  service text NOT NULL,
  color text NOT NULL CHECK (color IN ('green','yellow','orange','red')),
  changed_at timestamptz NOT NULL DEFAULT now(),
  detail jsonb
);
GRANT SELECT ON public.hiring_trigger_state TO authenticated;
GRANT ALL ON public.hiring_trigger_state TO service_role;
ALTER TABLE public.hiring_trigger_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read hiring trigger state" ON public.hiring_trigger_state FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.app_settings (key, value)
VALUES ('hiring_trigger_config', '{"cleaning_homes_per_pro":25,"cleaning_windows_per_day":3,"lawn_visits_per_day":8,"car_visits_per_day":6}'::jsonb)
ON CONFLICT (key) DO NOTHING;

SELECT cron.schedule('hiring-triggers-tick', '45 1,13 * * *', $job$SELECT public.cron_http_post('hiring-triggers-tick', 'hiring-triggers', '{"action":"tick"}'::jsonb);$job$);