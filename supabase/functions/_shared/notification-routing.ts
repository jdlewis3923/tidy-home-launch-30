export type MessagePurpose = 'admin_alert' | 'customer_transactional' | 'other';
export const OWNER_ALERT_PHONE = '+13052404465';

export function customerTransactionPurpose(name: string): MessagePurpose {
  return ['subscription_confirmed', 'welcome_signup', 'payment_receipt', 'renewal_confirmed',
    'invoice_paid', 'customer-welcome', 'customer-welcome-sms', 'plan-scope-confirm'].includes(name)
    ? 'customer_transactional' : /^(admin|owner|kpi)[-_:]/i.test(name) ? 'admin_alert' : 'other';
}

export function adminDigestHeld(purpose: MessagePurpose, isOwner: boolean, channel?: string): boolean {
  return purpose === 'admin_alert' && isOwner && !channel;
}

/** Justin's member transactions are immediate; ordinary customer/Pro windows stay intact. */
export function immediateOwnerTransaction(phone: string, purpose: MessagePurpose): boolean {
  return phone === OWNER_ALERT_PHONE && purpose === 'customer_transactional';
}

/** Owner alerts and digests to Justin's phone. Never blocked because his own customer record is a test record. */
export function ownerAlertText(phone: string, purpose: MessagePurpose, channel?: string): boolean {
  return purpose === 'admin_alert' && phone === OWNER_ALERT_PHONE && !!channel;
}
