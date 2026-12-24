-- Workforce & Capacity center (owner-approved Dec 24 2026). Service-role access only (admin UI reads through
-- the workforce-center edge function). Shadow mode: alerts stay off until workforce_config.alerts_enabled.
CREATE TABLE IF NOT EXISTS public.workforce_requisitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service text NOT NULL CHECK (service IN ('cleaning','lawn','car')),
  status text NOT NULL DEFAULT 'review_needed' CHECK (status IN ('review_needed','approved_to_source','sourcing','screening','candidate_identified','orientation_in_progress','capacity_ready','closed','deferred')),
  trigger_status text, cause text,
  gap_minutes_week integer NOT NULL DEFAULT 0, pro_equivalents integer,
  need_by date, recruit_by date, orientation_by date,
  owner text DEFAULT 'Justin', next_action text, next_action_due date,
  candidate_ids uuid[] NOT NULL DEFAULT '{}',
  deferral_reason text, deferred_until date,
  shadow boolean NOT NULL DEFAULT true,
  audit jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS workforce_requisitions_one_open_per_service ON public.workforce_requisitions (service) WHERE closed_at IS NULL;
ALTER TABLE public.workforce_requisitions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.channel_spend (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day date NOT NULL,
  channel text NOT NULL CHECK (channel IN ('lsa','meta','partners','community','nextdoor','referrals','door_hangers','organic')),
  cents integer NOT NULL CHECK (cents >= 0),
  source text NOT NULL DEFAULT 'manual',
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (day, channel, source)
);
ALTER TABLE public.channel_spend ENABLE ROW LEVEL SECURITY;

INSERT INTO public.app_settings (key, value) VALUES ('workforce_config', '{"alerts_enabled": false}'::jsonb) ON CONFLICT (key) DO NOTHING;
SELECT cron.schedule('workforce-center-snapshot', '25 1,13 * * *', $c$SELECT public.cron_http_post('workforce-center-snapshot', 'workforce-center', '{"action":"snapshot"}'::jsonb);$c$);
