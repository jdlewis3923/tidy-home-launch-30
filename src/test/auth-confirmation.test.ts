import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { authLinkInput, confirmAuthLink } from '@/lib/auth-confirmation';

describe('one-time account confirmation', () => {
  it('consumes a hashed email-change link only once on remount', async () => {
    const verifyOtp = vi.fn().mockResolvedValue({ data: { session: null }, error: null });
    const client = { auth: { verifyOtp } } as unknown as SupabaseClient;
    const href = 'https://jointidy.co/auth/confirm?type=email_change&token_hash=once';
    const [a, b] = await Promise.all([confirmAuthLink(client, href), confirmAuthLink(client, href)]);
    expect(verifyOtp).toHaveBeenCalledTimes(1);
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'once', type: 'email_change' });
    expect(a.error).toBeNull(); expect(b.error).toBeNull();
  });
  it('does not exchange an already-expired link', async () => {
    const verifyOtp = vi.fn();
    const client = { auth: { verifyOtp } } as unknown as SupabaseClient;
    const result = await confirmAuthLink(client, 'https://jointidy.co/reset-password#error_description=Expired&type=recovery');
    expect(result.error).toBe('Expired'); expect(verifyOtp).not.toHaveBeenCalled();
  });
  it('recognizes recovery and PKCE without exposing tokens', () => {
    expect(authLinkInput('https://jointidy.co/reset-password?code=one&type=recovery').code).toBe('one');
    expect(authLinkInput('https://jointidy.co/reset-password#type=recovery').type).toBe('recovery');
  });
});