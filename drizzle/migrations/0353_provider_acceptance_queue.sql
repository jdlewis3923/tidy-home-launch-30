CREATE TABLE public.provider_acceptance_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flow text NOT NULL CHECK (flow IN ('size','schedule')),
  service text NOT NULL CHECK (service IN ('cleaning','lawn','detailing')),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','waiting','complete')),
  steps jsonb NOT NULL DEFAULT '[]'::jsonb,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  current_step integer NOT NULL DEFAULT 0,
  next_run_at timestamptz NOT NULL DEFAULT now(),
  lease_token uuid,
  lease_expires_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.provider_acceptance_runs TO service_role;
ALTER TABLE public.provider_acceptance_runs ENABLE ROW LEVEL SECURITY;
CREATE INDEX provider_acceptance_runs_poll_idx ON public.provider_acceptance_runs (next_run_at) WHERE status IN ('queued','waiting');
COMMENT ON TABLE public.provider_acceptance_runs IS 'Private isolated test acceptance queue; temporary credentials and provider IDs are service-role only and removed with each completed run.';