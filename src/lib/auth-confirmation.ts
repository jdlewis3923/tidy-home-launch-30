import type { SupabaseClient, Session } from '@supabase/supabase-js';

type Confirmation = { session: Session | null; type: string; error: string | null };
const pending = new Map<string, Promise<Confirmation>>();

/** Consume each one-time link once, including React's development remount. */
export function confirmAuthLink(client: SupabaseClient, href: string): Promise<Confirmation> {
  const existing = pending.get(href);
  if (existing) return existing;
  const task = consume(client, href);
  pending.set(href, task);
  return task;
}

export function authLinkInput(href: string) {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.slice(1));
  return {
    type: url.searchParams.get('type') ?? hash.get('type') ?? '',
    tokenHash: url.searchParams.get('token_hash'),
    code: url.searchParams.get('code'),
    error: url.searchParams.get('error_description') ?? hash.get('error_description'),
  };
}

async function consume(client: SupabaseClient, href: string): Promise<Confirmation> {
  const input = authLinkInput(href);
  if (input.error) return { session: null, type: input.type, error: input.error };
  try {
    if (input.tokenHash) {
      if (!['recovery', 'email_change', 'signup', 'invite', 'magiclink'].includes(input.type)) {
        return { session: null, type: input.type, error: 'Invalid confirmation type.' };
      }
      const type = input.type as 'recovery' | 'email_change' | 'signup' | 'invite' | 'magiclink';
      const { data, error } = await client.auth.verifyOtp({ token_hash: input.tokenHash, type });
      return { session: data.session, type, error: error?.message ?? null };
    }
    if (input.code) {
      const { data, error } = await client.auth.exchangeCodeForSession(input.code);
      return { session: data.session, type: input.type, error: error?.message ?? null };
    }
    const { data, error } = await client.auth.getSession();
    return { session: data.session, type: input.type, error: error?.message ?? null };
  } catch {
    return { session: null, type: input.type, error: 'Confirmation is unavailable. Please request a new link.' };
  }
}