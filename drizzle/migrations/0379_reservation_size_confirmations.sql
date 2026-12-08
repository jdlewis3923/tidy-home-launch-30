CREATE TABLE public.reservation_size_confirmations (
  reservation_id uuid PRIMARY KEY REFERENCES public.reservations(id) ON DELETE CASCADE,
  alerted_at timestamptz,
  claimed_at timestamptz,
  sent_at timestamptz,
  channel text CHECK (channel IN ('sms','email','sms_and_email')),
  kind text CHECK (kind IN ('confirmed','approve','quote')),
  state text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting','sent','failed')),
  detail jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.reservation_size_confirmations TO authenticated;
GRANT ALL ON public.reservation_size_confirmations TO service_role;
ALTER TABLE public.reservation_size_confirmations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read size confirmations" ON public.reservation_size_confirmations FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
COMMENT ON TABLE public.reservation_size_confirmations IS 'Ledger for the automatic "we confirmed your size" message (text with consent, else email) and the 20-hour owner alert. Written only by assisted-reservation tick.';