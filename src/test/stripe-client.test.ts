import { beforeEach, describe, expect, it, vi } from 'vitest';

const { loadStripe } = vi.hoisted(() => ({ loadStripe: vi.fn().mockResolvedValue({}) }));
vi.mock('@stripe/stripe-js/pure', () => ({ loadStripe }));

describe('Stripe live publishable key', () => {
  beforeEach(() => {
    vi.resetModules();
    loadStripe.mockClear();
    sessionStorage.clear();
    vi.stubEnv('VITE_STRIPE_PUBLISHABLE_KEY_LIVE', '');
  });

  it('loads the owner-provided live account key when the server reports live', async () => {
    const client = await import('@/lib/stripe-client');
    client.rememberStripeMode('live');
    expect(client.publishableKeyMode()).toBe('live');
    expect(client.stripeModeMismatch('live')).toBe(false);
    await client.getStripe('live');
    expect(loadStripe).toHaveBeenCalledWith('pk_live_51SPZXpD7AxvAjJGvTbxtytdsJLsMhTvQJmA3CFuvNJFjHdtkMu9yn7qaJ8BXxvXSCh2C9bnKMcCVPt38TyQ9U5UJ00lbVnqeL0');
  });
  it('does not load Stripe until payment explicitly requests it and reuses the request', async () => {
    const client = await import('@/lib/stripe-client');
    expect(loadStripe).not.toHaveBeenCalled();
    const first = client.getStripe('live');
    expect(client.getStripe('live')).toBe(first);
    await first;
    expect(loadStripe).toHaveBeenCalledTimes(1);
  });
});