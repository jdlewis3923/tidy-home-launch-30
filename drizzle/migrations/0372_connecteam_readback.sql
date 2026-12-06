CREATE TABLE public.connecteam_readback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.connecteam_readback TO authenticated;
GRANT ALL ON public.connecteam_readback TO service_role;
ALTER TABLE public.connecteam_readback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read Connecteam readback" ON public.connecteam_readback FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));