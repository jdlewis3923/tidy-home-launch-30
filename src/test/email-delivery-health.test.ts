import { describe, expect, it } from 'vitest';
import { deliveryHealth, type DeliveryHealthRow } from '../lib/email-delivery-health';
const row = (id: string, status = 'sent', extra: Partial<DeliveryHealthRow> = {}): DeliveryHealthRow => ({
  id, status, channel: 'email', triggered_at: '2026-12-03T05:00:00Z', delivered_at: null,
  brevo_message_id: `receipt-${id}`, twilio_sid: null, ...extra,
});
describe('delivery evidence', () => {
  it('does not treat acceptance as delivery', () => {
    expect(deliveryHealth([row('1')])).toMatchObject({ accepted: 1, delivered: 0, deliveryRate: 0, pendingReceipts: 1 });
  });
  it('counts a delivery timestamp or delivered status as proof', () => {
    expect(deliveryHealth([row('1', 'delivered'), row('2', 'sent', { delivered_at: '2026-12-03T05:00:01Z' })])).toMatchObject({ delivered: 2, deliveryRate: 100, pendingReceipts: 0 });
  });
  it('deduplicates provider IDs including bracketed email IDs', () => {
    expect(deliveryHealth([row('1', 'sent'), row('2', 'delivered', { brevo_message_id: '<receipt-1>', triggered_at: '2026-12-03T05:00:02Z' })])).toMatchObject({ total: 1, delivered: 1 });
  });
  it('counts bounces separately and does not resurrect earlier delivery', () => {
    expect(deliveryHealth([row('1', 'delivered'), row('2', 'bounced', { brevo_message_id: 'receipt-1', triggered_at: '2026-12-03T05:01:00Z' })])).toMatchObject({ total: 1, delivered: 0, bounced: 1, bounceRate: 100 });
  });
  it('has unknown rates when there is no traffic', () => {
    expect(deliveryHealth([])).toMatchObject({ total: 0, deliveryRate: null, bounceRate: null });
  });
});