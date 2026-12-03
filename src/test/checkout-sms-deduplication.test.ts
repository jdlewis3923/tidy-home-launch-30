import { describe, expect, it, vi } from 'vitest';
import { canonicalSmsKey, deliverSmsOnce, smsDeliveryStore } from '../../supabase/functions/_shared/transactional-sms-delivery';
import { customerEventEmailKey, type EmailDeliveryStore } from '../../supabase/functions/_shared/transactional-email-delivery';
import { queueSms } from '../../supabase/functions/_shared/sms-window';

function ledger(): EmailDeliveryStore {
  const rows = new Map<string, { state: string; token: string; messageId?: string | null }>();
  return {
    claim: async key => {
      const prior = rows.get(key);
      if (prior && prior.state !== 'failed') return { ...prior, claimed: false };
      const row = { state: 'sending', token: crypto.randomUUID() };
      rows.set(key, row); return { ...row, claimed: true };
    },
    finish: async (key, token, state, messageId) => {
      if (rows.get(key)?.token !== token) throw new Error('wrong token');
      rows.set(key, { token, state, messageId });
    },
  };
}
describe('checkout/reservation texts are claimed at send time', () => {
  for (const action of ['Back', 'refresh', 'resubmit']) {
    it(`${action} retains the reservation/template key despite update count or new invite token`, async () => {
      const store = ledger(); const send = vi.fn(async () => ({ sent: true as const, message_sid: 'SM-one', status: 'queued' }));
      for (const suffix of ['1', '2', 'newtoken:Wednesday:morning']) {
        await deliverSmsOnce(store, canonicalSmsKey(`reservation_confirm:e49d88b6:${suffix}`), send);
      }
      expect(send).toHaveBeenCalledTimes(1);
      expect(canonicalSmsKey('reservation_convert:e49d88b6:oldtoken:Wednesday:morning')).toBe('reservation_convert:e49d88b6');
      expect(canonicalSmsKey('reservation_convert:e49d88b6:newtoken:Thursday:afternoon')).toBe('reservation_convert:e49d88b6');
    });
  }
  it('double-click and concurrent outbox/direct delivery call the provider once', async () => {
    const store = ledger(); const send = vi.fn(async () => ({ sent: true as const, message_sid: 'SM-one', status: 'queued' }));
    await Promise.all([deliverSmsOnce(store, 'one-reservation-confirm', send), deliverSmsOnce(store, 'one-reservation-confirm', send)]);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('accepted sends retain the success envelope and carrier SID required by outbox callers', async () => {
    expect(await deliverSmsOnce(ledger(), 'one', async () => ({ sent: true, message_sid: 'SM-receipt', status: 'queued' })))
      .toMatchObject({ ok: true, sent: true, message_sid: 'SM-receipt', status: 'queued' });
  });
  it('a timeout remains pending and cannot send again on outbox retry', async () => {
    const store = ledger(); const send = vi.fn(async () => { throw new Error('timeout'); });
    expect(await deliverSmsOnce(store, 'one', send)).toMatchObject({ sent: false, reason: 'delivery_pending' });
    await deliverSmsOnce(store, 'one', send);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('fails closed when claim storage is unavailable', async () => {
    const store = smsDeliveryStore({ rpc: async () => ({ data: null, error: 'unavailable' }) });
    const send = vi.fn();
    expect(await deliverSmsOnce(store, 'one', send)).toMatchObject({ sent: false, reason: 'delivery_tracking_error' });
    expect(send).not.toHaveBeenCalled();
  });
  it('queue uniqueness uses reservation/template, not navigation version', async () => {
    const keys: string[] = [];
    const admin = { from: () => ({ insert: async (row: { idempotency_key: string }) => {
      const exists = keys.includes(row.idempotency_key); if (!exists) keys.push(row.idempotency_key);
      return { error: exists ? { code: '23505' } : null };
    } }) };
    for (const suffix of ['1', '2']) await queueSms(admin, { to_phone_e164: '+13055550100', idempotency_key: `reservation_confirm:e49d88b6:${suffix}` }, 'test', new Date());
    expect(keys).toEqual(['reservation_confirm:e49d88b6']);
  });
  it('different templates remain independently deliverable', () => {
    expect(canonicalSmsKey('reservation_confirm:e49d88b6:1')).not.toBe(canonicalSmsKey('reservation_convert:e49d88b6:token'));
    expect(canonicalSmsKey('invoice_paid:invoice-2')).toBe('invoice_paid:invoice-2');
  });
  it('checkout welcome and paid confirmation remain stable across dates', () => {
    expect(customerEventEmailKey('welcome_signup', {}, 'member-one')).toBe('customer-event:welcome_signup:member-one');
    expect(customerEventEmailKey('subscription_confirmed', { subscription_id: 'sub-one' }, 'member-one')).toBe('customer-event:subscription_confirmed:sub-one');
    expect(customerEventEmailKey('payment_failed', { stripe_invoice_id: 'invoice-one' })).toBe('customer-event:payment_failed:invoice-one');
    expect(customerEventEmailKey('subscription_confirmed', {})).toBeUndefined();
  });
});