import { afterEach, describe, expect, it, vi } from 'vitest';
import { customerEventEmailKey, deliverEmailOnce, reservationEmailKey, restEmailDeliveryStore, type EmailDeliveryStore } from '../../supabase/functions/_shared/transactional-email-delivery';
import { sendBrevoEmail } from '../../supabase/functions/_shared/brevo-send';

vi.mock('../../supabase/functions/_shared/integration-log.ts', () => ({ logIntegrationEvent: vi.fn(async () => {}) }));
afterEach(() => vi.unstubAllGlobals());

function memoryStore() {
  const records = new Map<string, { state: string; token: string; messageId?: string | null }>();
  const store: EmailDeliveryStore = {
    claim: async (key) => {
      const prior = records.get(key);
      if (prior && prior.state !== 'failed') return { ...prior, claimed: false };
      const record = { state: 'sending', token: crypto.randomUUID() };
      records.set(key, record);
      return { ...record, claimed: true };
    },
    finish: async (key, token, state, messageId) => {
      const record = records.get(key);
      if (!record || record.token !== token) throw new Error('claim mismatch');
      records.set(key, { ...record, state, messageId });
    },
  };
  return { store, records };
}

describe('checkout back/re-entry does not resend the same email', () => {
  it('sends one reservation confirmation across repeat submission, back and reload', async () => {
    const { store } = memoryStore();
    const key = reservationEmailKey('confirm', 'e49d88b6', ' JDLEWIS3923@gmail.com ');
    const send = vi.fn(async () => ({ sent: true, messageId: 'brevo-receipt-1' }));
    await deliverEmailOnce(store, key, 'jdlewis3923@gmail.com', send);
    for (let i = 0; i < 3; i++) expect(await deliverEmailOnce(store, key, 'jdlewis3923@gmail.com', send)).toMatchObject({ sent: true, alreadySent: true, messageId: 'brevo-receipt-1' });
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('atomically prevents two concurrent calls from sending twice', async () => {
    const { store } = memoryStore();
    const send = vi.fn(async () => ({ sent: true, messageId: 'one-id' }));
    const results = await Promise.all([deliverEmailOnce(store, 'confirm:reservation', 'a@example.com', send), deliverEmailOnce(store, 'confirm:reservation', 'a@example.com', send)]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(results.filter(r => r.reason === 'delivery_pending')).toHaveLength(1);
  });
  it('permits recovery after a definite provider rejection, then stops', async () => {
    const { store } = memoryStore();
    const send = vi.fn().mockResolvedValueOnce({ sent: false, reason: 'http_error', status: 400 }).mockResolvedValue({ sent: true, messageId: 'recovered' });
    await deliverEmailOnce(store, 'confirm:reservation', 'a@example.com', send);
    await deliverEmailOnce(store, 'confirm:reservation', 'a@example.com', send);
    await deliverEmailOnce(store, 'confirm:reservation', 'a@example.com', send);
    expect(send).toHaveBeenCalledTimes(2);
  });
  for (const result of [{ sent: false, reason: 'network_error' }, { sent: false, reason: 'http_error', status: 503 }, { sent: true, messageId: null }, { sent: false, reason: 'provider_duplicate', status: 400 }]) {
    it(`never automatically repeats uncertain ${JSON.stringify(result)}`, async () => {
      const { store, records } = memoryStore();
      const send = vi.fn(async () => result);
      await deliverEmailOnce(store, 'confirm:reservation', 'a@example.com', send);
      expect(records.get('confirm:reservation')?.state).toBe('uncertain');
      expect(await deliverEmailOnce(store, 'confirm:reservation', 'a@example.com', send)).toMatchObject({ sent: false, reason: 'delivery_pending' });
      expect(send).toHaveBeenCalledTimes(1);
    });
  }
  it('fails closed when the durable record cannot be claimed', async () => {
    const { store } = memoryStore(); store.claim = async () => { throw new Error('db down'); };
    const send = vi.fn();
    expect(await deliverEmailOnce(store, 'confirm:reservation', 'a@example.com', send)).toMatchObject({ sent: false, reason: 'delivery_tracking_error' });
    expect(send).not.toHaveBeenCalled();
  });
  it('does not claim successful delivery if receipt persistence fails', async () => {
    const { store } = memoryStore(); store.finish = async () => { throw new Error('db down'); };
    const send = vi.fn(async () => ({ sent: true, messageId: 'accepted-id' }));
    expect(await deliverEmailOnce(store, 'confirm:reservation', 'a@example.com', send)).toMatchObject({ sent: false, reason: 'delivery_tracking_error' });
    await deliverEmailOnce(store, 'confirm:reservation', 'a@example.com', send);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('keeps identical conversion requests stable but separates an actual schedule change', () => {
    const assignment = { day: 'Wednesday', window: 'morning', pro: 'Alex' };
    const key = reservationEmailKey('convert', 'e49d88b6', 'jdlewis3923@gmail.com', assignment);
    expect(key).toBe('reservation-convert:e49d88b6:jdlewis3923@gmail.com:Wednesday:morning:Alex');
    expect(reservationEmailKey('convert', 'e49d88b6', 'JDLEWIS3923@gmail.com', assignment)).toBe(key);
    expect(reservationEmailKey('convert', 'e49d88b6', 'jdlewis3923@gmail.com', { ...assignment, day: 'Thursday' })).not.toBe(key);
  });
  it('welcome is once per account; payment confirmations once per subscription and receipts per invoice', () => {
    expect(customerEventEmailKey('welcome_signup', {}, 'owner-user')).toBe('customer-event:welcome_signup:owner-user');
    expect(customerEventEmailKey('subscription_confirmed', { subscription_id: 'sub-45' }, 'owner-user')).toBe('customer-event:subscription_confirmed:sub-45');
    expect(customerEventEmailKey('payment_failed', { invoice_id: 'in-1' }, 'owner-user')).not.toBe(customerEventEmailKey('payment_failed', { invoice_id: 'in-2' }, 'owner-user'));
    expect(customerEventEmailKey('payment_failed', { stripe_invoice_id: 'in-live-1' }, 'owner-user')).toBe('customer-event:payment_failed:in-live-1');
    expect(customerEventEmailKey('visit_complete', {}, 'owner-user')).toBeUndefined();
  });
  it('uses protected claim RPCs and requires persisted receipt acknowledgment', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ claimed: true, token: 'token', state: 'sending' }))).mockResolvedValueOnce(new Response('false'));
    const store = restEmailDeliveryStore('https://backend.invalid', 'test-only-key', fetcher);
    await store.claim('confirm:reservation', 'a@example.com');
    expect(String(fetcher.mock.calls[0]?.[0])).toBe('https://backend.invalid/rest/v1/rpc/claim_transactional_email');
    await expect(store.finish('confirm:reservation', 'token', 'accepted', 'real-id')).rejects.toThrow('not saved');
  });
  it('the actual central sender reuses a durable accepted ID without any provider call', async () => {
    vi.stubGlobal('Deno', { env: { get: (name: string) => ({ SUPABASE_URL: 'https://backend.invalid', SUPABASE_SERVICE_ROLE_KEY: 'test-only' }[name]) } });
    const fetcher = vi.fn(async (url: unknown) => {
      expect(String(url)).toContain('/rpc/claim_transactional_email');
      return new Response(JSON.stringify({ claimed: false, state: 'accepted', token: 'stored-token', messageId: 'original-provider-id' }));
    });
    const result = await sendBrevoEmail({ to: 'jdlewis3923@gmail.com', marketing: false, idempotencyKey: 'reservation-confirm:owner', subject: 'Confirmation', htmlContent: '<p>Reserved</p>', fetchImpl: fetcher });
    expect(result).toMatchObject({ sent: true, alreadySent: true, messageId: 'original-provider-id' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('provider transport retries reuse exactly one UUID instead of creating new emails', async () => {
    const payloads: Array<{ headers: { idempotencyKey: string } }> = [];
    const fetcher = vi.fn(async (_url: unknown, init?: RequestInit) => {
      payloads.push(JSON.parse(String(init?.body)));
      return payloads.length === 1 ? new Response('{}', { status: 503 }) : new Response(JSON.stringify({ messageId: 'one-provider-id' }), { status: 201 });
    });
    const result = await sendBrevoEmail({ to: 'a@example.com', marketing: false, subject: 'Confirmation', htmlContent: '<p>Reserved</p>', apiKey: 'test-only', lovableApiKey: 'test-only', fetchImpl: fetcher });
    expect(result.messageId).toBe('one-provider-id');
    expect(payloads).toHaveLength(2);
    expect(payloads[0]?.headers.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(payloads[0]?.headers.idempotencyKey).toBe(payloads[1]?.headers.idempotencyKey);
  });
});