import { describe, expect, it, vi } from 'vitest';
import { cardExpiryFacts, savedCardExpiry } from '../../supabase/functions/_shared/card-expiry';
import { webhookDeliveryStats } from '../../supabase/functions/_shared/webhook-delivery';

const at = new Date('2026-12-02T09:01:00Z');
const card = { status: 'active', is_test: false, stripe_customer_id: 'cus_saved', card_brand: 'visa', card_last4: '4242', card_exp_month: 12, card_exp_year: 2026 };
describe('card expiry eligibility', () => {
  it('requires a real saved card expiry rather than a reservation', () => {
    expect(cardExpiryFacts({ status: 'active' }, at)).toBeNull();
  });
  it('never uses blank or invalid months', () => {
    expect(cardExpiryFacts({ ...card, card_exp_month: null }, at)).toBeNull();
    expect(cardExpiryFacts({ ...card, card_exp_month: 13 }, at)).toBeNull();
  });
  it('excludes test plans', () => expect(cardExpiryFacts({ ...card, is_test: true }, at)).toBeNull());
  it('excludes inactive plans', () => expect(cardExpiryFacts({ ...card, status: 'canceled' }, at)).toBeNull());
  it('excludes distant expiry dates', () => expect(cardExpiryFacts({ ...card, card_exp_year: 2027 }, at)).toBeNull());
  it('derives a valid expiry and last four from the saved card', () => {
    expect(cardExpiryFacts(card, at)?.deadline).toBe('2026-12-31');
    expect(cardExpiryFacts(card, at)?.CARD_LAST4).toBe('4242');
  });
  it('stops at an unlinked reservation contact and never calls the email provider', async () => {
    const fetchImpl = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response('[]', { status: 200 }));
    expect(await savedCardExpiry('preview@example.invalid', 'https://backend.invalid', 'test-only-key', fetchImpl, at)).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]?.[0]).toContain('/rest/v1/contacts');
  });
});
describe('webhook KPI classification', () => {
  it('does not count the checkout API retry as a webhook failure', () => {
    const stats = webhookDeliveryStats([
      { source: 'stripe', event: 'subscription.create.embedded', status: 'success' },
      { source: 'stripe', event: 'evt_1UiLGRD7AxvAjJGvqMpgNeyo', status: 'success' },
      { source: 'stripe', event: 'subscription.create.embedded', status: 'error' },
      { source: 'stripe', event: 'subscription.create.embedded', status: 'success' },
    ]);
    expect(stats).toEqual({ total: 1, ok: 1, excluded: 3, value: 100 });
  });
  it('keeps genuine webhook errors critical instead of hiding them', () => {
    expect(webhookDeliveryStats([{ source: 'stripe', event: 'evt_failed', status: 'error' }]).value).toBe(0);
  });
  it('excludes explicitly marked test callbacks', () => {
    expect(webhookDeliveryStats([{ source: 'twilio', event: 'status_webhook', status: 'error', detail: { is_test: true } }]).value).toBeNull();
  });
  it('does not turn no traffic into a failed delivery', () => expect(webhookDeliveryStats([]).value).toBeNull());
});