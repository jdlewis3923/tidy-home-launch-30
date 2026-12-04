import { describe, expect, it, vi, beforeEach } from 'vitest';
import { sameCheckoutEmail } from '@/lib/checkout-identity';
import { provisionAccount } from '@/lib/account-provisioning';
import type { ConfigState } from '@/lib/dashboard-pricing';
const mocks = vi.hoisted(() => ({ getUser: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(), upsert: vi.fn(), rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: mocks, from: () => ({ upsert: mocks.upsert }), rpc:mocks.rpc } }));
const state = { email: 'jdlewis3923@gmail.com', password: '' } as ConfigState;
describe('checkout authenticated identity', () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.upsert.mockResolvedValue({ error: null }); mocks.rpc.mockResolvedValue({error:null}); });
  it('reuses only the verified same-email account without another login or signup', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'owner', email: state.email } } });
    expect(await provisionAccount(state)).toEqual({ ok: true, userId: 'owner' });
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
    expect(mocks.signUp).not.toHaveBeenCalled();
    expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'owner' }), { onConflict: 'user_id' });
  });
  it('does not reuse a different signed-in account', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'other', email: 'other@example.com' } } });
    mocks.signInWithPassword.mockResolvedValue({ data: { user: { id: 'owner' } }, error: null });
    expect(await provisionAccount(state)).toEqual({ ok: true, userId: 'owner' });
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: state.email, password: '' });
  });
  it('still authenticates without a verified user', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null } });
    mocks.signInWithPassword.mockResolvedValue({ data: { user: { id: 'owner' } }, error: null });
    expect(await provisionAccount(state)).toEqual({ ok: true, userId: 'owner' });
    expect(mocks.signInWithPassword).toHaveBeenCalledOnce();
  });
  it('matches only nonempty normalized email identities', () => {
    expect(sameCheckoutEmail(' JDLEWIS3923@gmail.com ', state.email)).toBe(true);
    expect(sameCheckoutEmail(null, state.email)).toBe(false);
    expect(sameCheckoutEmail('', '')).toBe(false);
    expect(sameCheckoutEmail('other@example.com', state.email)).toBe(false);
  });
  it('never reports success when profile persistence fails', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'owner', email: state.email } } });
    mocks.upsert.mockResolvedValue({ error: { message: 'write failed' } });
    expect(await provisionAccount(state)).toEqual({ ok: false, message: 'could not save your profile. please try again.' });
  });
});