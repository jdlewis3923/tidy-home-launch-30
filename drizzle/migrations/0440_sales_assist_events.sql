CREATE TABLE IF NOT EXISTS public.sales_assist_events (id bigint generated always as identity primary key, call_sid text not null, track text not null check (track in ('customer','owner')), text text not null, sequence_id integer, created_at timestamptz not null default now());
GRANT SELECT ON public.sales_assist_events TO authenticated;
GRANT ALL ON public.sales_assist_events TO service_role;
CREATE INDEX IF NOT EXISTS sales_assist_events_call_idx ON public.sales_assist_events (call_sid, id);
ALTER TABLE public.sales_assist_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "admins read sales assist events" ON public.sales_assist_events;
CREATE POLICY "admins read sales assist events" ON public.sales_assist_events FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'::app_role));
INSERT INTO public.app_settings (key, value) VALUES ('sales_assist','{"enabled":true,"live_transcription":false}') ON CONFLICT (key) DO NOTHING;