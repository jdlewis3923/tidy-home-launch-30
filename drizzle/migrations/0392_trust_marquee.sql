CREATE TABLE public.trust_marquee (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label_en text NOT NULL CHECK (char_length(btrim(label_en)) BETWEEN 2 AND 40 AND label_en !~ '[$#]'),
  label_es text NOT NULL CHECK (char_length(btrim(label_es)) BETWEEN 2 AND 48 AND label_es !~ '[$#]'),
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
CREATE INDEX trust_marquee_order_idx ON public.trust_marquee (sort_order);

GRANT SELECT ON public.trust_marquee TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trust_marquee TO authenticated;
GRANT ALL ON public.trust_marquee TO service_role;

ALTER TABLE public.trust_marquee ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Visitors read active trust items" ON public.trust_marquee
  FOR SELECT TO anon USING (is_active);
CREATE POLICY "Signed-in read active trust items, admins read all" ON public.trust_marquee
  FOR SELECT TO authenticated USING (is_active OR (select public.has_role((select auth.uid()), 'admin'::app_role)));
CREATE POLICY "Admins add trust items" ON public.trust_marquee
  FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::app_role)));
CREATE POLICY "Admins edit trust items" ON public.trust_marquee
  FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::app_role)))
  WITH CHECK ((select public.has_role((select auth.uid()), 'admin'::app_role)));
CREATE POLICY "Admins delete trust items" ON public.trust_marquee
  FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'::app_role)));

INSERT INTO public.trust_marquee (label_en, label_es, sort_order) VALUES
  ('Background-checked Pros', 'Pros con antecedentes verificados', 10),
  ('Insured', 'Asegurados', 20),
  ('48-hour guarantee', 'Garantía de 48 horas', 30),
  ('Same Pro every visit', 'El mismo Pro en cada visita', 40),
  ('No card to reserve', 'Sin tarjeta para reservar', 50);