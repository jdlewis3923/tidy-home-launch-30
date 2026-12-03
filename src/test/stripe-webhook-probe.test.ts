import { expect, it } from 'vitest';
import { safeWebhookProbe } from '../../supabase/functions/_shared/stripe-webhook-probe';
const probe = { livemode: true, type: 'payment_intent.created', data: { object: { status: 'requires_payment_method', metadata: { purpose: 'live_key_proof' } } } };
it('permits only the existing unconfirmed live proof event', () => {
  expect(safeWebhookProbe(probe)).toBe(true);
  expect(safeWebhookProbe({ ...probe, livemode: false })).toBe(false);
  expect(safeWebhookProbe({ ...probe, type: 'invoice.paid' })).toBe(false);
  expect(safeWebhookProbe({ ...probe, data: { object: { ...probe.data.object, status: 'succeeded' } } })).toBe(false);
  expect(safeWebhookProbe({ ...probe, data: { object: { ...probe.data.object, metadata: { purpose: 'customer_checkout' } } } })).toBe(false);
});