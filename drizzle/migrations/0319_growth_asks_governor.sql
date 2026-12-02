ALTER TABLE public.member_asks DROP CONSTRAINT member_asks_kind_chk;
ALTER TABLE public.member_asks ADD CONSTRAINT member_asks_kind_chk CHECK (kind IN ('review','referral','bundle','addon'));
ALTER TABLE public.member_asks ADD COLUMN IF NOT EXISTS channels text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.member_asks ADD COLUMN IF NOT EXISTS skip_reason text;
UPDATE public.member_asks SET channels = ARRAY['sms'] WHERE status = 'sent' AND channels = '{}';
CREATE INDEX IF NOT EXISTS member_asks_user_created ON public.member_asks(user_id, created_at);
ALTER TABLE public.visits ADD COLUMN IF NOT EXISTS neighbor_hangers_left integer CHECK (neighbor_hangers_left IS NULL OR neighbor_hangers_left BETWEEN 0 AND 5);