import { describe, expect, it } from 'vitest';
import { OWNER_ALERT_PHONE, ownerAlertText } from '../../supabase/functions/_shared/notification-routing';
import { proSmsAccepted, ownerSmsHeld, smsDigestHeld } from '../../supabase/functions/_shared/pro-sms-result';

describe('Required Pro SMS acceptance', () => {
  it('holds only the exact owner number, never ordinary customer numbers', () => {
    expect(ownerSmsHeld('+13052404465', '+13052404465')).toBe(true);
    expect(ownerSmsHeld('+13052404466', '+13052404465')).toBe(false);
  });
  it('allows the explicitly approved owner test channel', () => {
    expect(ownerSmsHeld('+13052404465', '+13052404465', 'test')).toBe(false);
  });
  it('exempts only owner alerts to the owner phone from the test-record block', () => {
    expect(ownerAlertText(OWNER_ALERT_PHONE, 'admin_alert', 'urgent')).toBe(true);
    expect(ownerAlertText(OWNER_ALERT_PHONE, 'admin_alert')).toBe(false);
    expect(ownerAlertText(OWNER_ALERT_PHONE, 'customer_transactional', 'urgent')).toBe(false);
    expect(ownerAlertText('+13052404466', 'admin_alert', 'urgent')).toBe(false);
  });
  it('recognizes a digest hold without claiming carrier acceptance', () => {
    expect(smsDigestHeld({ok:true,sent:false,held_for_digest:true})).toBe(true);
    expect(smsDigestHeld({ok:true,sent:true,message_sid:'SM-test'})).toBe(false);
  });
  it('requires a sent result and carrier message identifier', () => {
    expect(proSmsAccepted({ok:true,sent:true,message_sid:'SM-test'})).toBe(true);
    expect(proSmsAccepted({ok:true,sent:true,message_sid:null})).toBe(false);
  });
  it('does not report a skipped, dry-run or digest-held text as sent', () => {
    expect(proSmsAccepted({ok:true,sent:false,reason:'duplicate_idempotency_key'})).toBe(false);
    expect(proSmsAccepted({ok:true,sent:false,dry_run:true})).toBe(false);
    expect(proSmsAccepted({ok:true,sent:false,held_for_digest:true})).toBe(false);
  });
});