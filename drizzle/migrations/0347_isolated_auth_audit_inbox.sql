CREATE TABLE public.isolated_auth_audit_inbox (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient text NOT NULL CHECK (recipient ~* '^agent-test\+[a-z0-9-]+@example\.com$'), action_type text NOT NULL, confirmation_url text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.isolated_auth_audit_inbox TO service_role;
REVOKE ALL ON public.isolated_auth_audit_inbox FROM anon, authenticated;
ALTER TABLE public.isolated_auth_audit_inbox ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.isolated_auth_audit_inbox IS 'Temporary no-send test inbox; service-only auth links, purged by audit cleanup.';