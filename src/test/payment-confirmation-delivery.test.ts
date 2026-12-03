import { describe, expect, it } from 'vitest';
import { confirmationPhone } from '../../supabase/functions/_shared/customer-confirmation';
import { adminDigestHeld, customerTransactionPurpose, immediateOwnerTransaction } from '../../supabase/functions/_shared/notification-routing';
import { ownerSmsHeld } from '../../supabase/functions/_shared/pro-sms-result';
import { webhookSigningSecrets, verifyWebhookWithSecrets, signatureFailureLog } from '../../supabase/functions/_shared/stripe-webhook-verification';

describe('paid customer contact', () => {
  it('fills confirmation phone from the reservation in E.164', () => {
    expect(confirmationPhone('(305) 240-4465', '+17865550100')).toBe('+13052404465');
  });
  it('falls back to the profile when reservation phone is missing or invalid', () => {
    expect(confirmationPhone(null, '3052404465')).toBe('+13052404465');
    expect(confirmationPhone('invalid', '13052404465')).toBe('+13052404465');
    expect(confirmationPhone(null, null)).toBeNull();
  });
});

describe('admin versus member delivery', () => {
  it('holds only admin texts to the exact owner destination', () => {
    expect(ownerSmsHeld('+13052404465', '+13052404465', undefined, 'admin_alert')).toBe(true);
    expect(ownerSmsHeld('+17865550100', '+17865550100', undefined, 'admin_alert')).toBe(false);
    expect(ownerSmsHeld('+13052404465', '+13052404465', undefined, 'customer_transactional')).toBe(false);
  });
  for (const event of ['subscription_confirmed', 'welcome_signup', 'payment_receipt']) {
    it(`delivers Justin's ${event} immediately, without a digest hold`, () => {
      const purpose = customerTransactionPurpose(event);
      expect(purpose).toBe('customer_transactional');
      expect(adminDigestHeld(purpose, true)).toBe(false);
      expect(immediateOwnerTransaction('+13052404465', purpose)).toBe(true);
      expect(immediateOwnerTransaction('+17865550100', purpose)).toBe(false);
    });
  }
  it('retains admin digest and authorized dispatcher behavior', () => {
    expect(adminDigestHeld('admin_alert', true)).toBe(true);
    expect(adminDigestHeld('admin_alert', true, 'digest')).toBe(false);
    expect(immediateOwnerTransaction('+13052404465', 'admin_alert')).toBe(false);
  });
});

describe('Stripe signing-secret rotation', () => {
  for (const accepted of ['test-signing-value', 'primary-signing-value', 'live-signing-value']) {
    it(`accepts the configured ${accepted.split('-')[0]} signing secret`, async () => {
      const secrets = webhookSigningSecrets('test-signing-value', 'primary-signing-value', 'live-signing-value');
      const result = await verifyWebhookWithSecrets(secrets, async secret => {
        if (secret !== accepted) throw new Error('Signature mismatch');
        return { id: 'evt_verified', livemode: accepted !== 'test-signing-value' };
      });
      expect(result.event?.id).toBe('evt_verified');
      expect(result.reason).toBeNull();
    });
  }
  it('fails closed and produces an allowed log with the signature reason, not secrets or payloads', async () => {
    const result = await verifyWebhookWithSecrets(['incorrect'], async () => {
      throw new Error('No matching signature whsec_private\nprivate request content');
    });
    expect(result.event).toBeNull();
    expect(signatureFailureLog(result.reason ?? '')).toEqual({
      source: 'internal', event: 'stripe-webhook.signature_verification_failed', status: 'error',
      error_message: 'No matching signature [redacted]', detail: { function: 'stripe-webhook' },
    });
  });
});