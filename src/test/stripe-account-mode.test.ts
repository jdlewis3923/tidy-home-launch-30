import { afterEach, describe, expect, it } from 'vitest';

const env = new Map<string, string>();
(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => env.get(k) } };
const { isIsolatedTestAccount, stripeModeFor, stripeSecretKeyFor } = await import('../../supabase/functions/_shared/stripe-mode.ts');

afterEach(() => env.clear());

describe('per-account Stripe mode', () => {
  it('real members keep the server-wide live mode', () => {
    expect(stripeModeFor('justin@jointidy.co')).toBe('live');
    expect(stripeModeFor('someone@example.com')).toBe('live');
    expect(stripeModeFor('agent-test+abc@example.org')).toBe('live');
    expect(stripeModeFor(null)).toBe('live');
  });

  it('only isolated agent test accounts use test mode', () => {
    expect(isIsolatedTestAccount('agent-test+b9eb12e9@example.com')).toBe(true);
    expect(stripeModeFor('agent-test+b9eb12e9@example.com')).toBe('test');
    expect(isIsolatedTestAccount('agent-test@example.com')).toBe(false);
    expect(isIsolatedTestAccount('x.agent-test+1@example.com')).toBe(false);
  });

  it('test mode never receives the live key', () => {
    env.set('STRIPE_SECRET_KEY', 'sk_live_x');
    env.set('STRIPE_TEST_SECRET_KEY', 'sk_test_y');
    expect(stripeSecretKeyFor('test')).toBe('sk_test_y');
    expect(stripeSecretKeyFor('live')).toBe('sk_live_x');
  });
});

describe('member-scoped Stripe key', () => {
  it('uses the test key only for an isolated test member and live otherwise', async () => {
    env.set('STRIPE_SECRET_KEY', 'sk_live_x');
    env.set('STRIPE_TEST_SECRET_KEY', 'sk_test_y');
    const { stripeSecretKeyForUser } = await import('../../supabase/functions/_shared/stripe-mode.ts');
    const admin = (email: string | null, fail = false) => ({ auth: { admin: { getUserById: async () => { if (fail) throw new Error('down'); return { data: { user: { email } } }; } } } });
    expect(await stripeSecretKeyForUser(admin('agent-test+1@example.com'), 'u1')).toBe('sk_test_y');
    expect(await stripeSecretKeyForUser(admin('member@gmail.com'), 'u2')).toBe('sk_live_x');
    expect(await stripeSecretKeyForUser(admin(null, true), 'u3')).toBe('sk_live_x');
  });
});
