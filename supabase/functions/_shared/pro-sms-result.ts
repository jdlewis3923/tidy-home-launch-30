import { adminDigestHeld, OWNER_ALERT_PHONE, type MessagePurpose } from './notification-routing.ts';

/** A successful HTTP response alone does not establish an accepted SMS. */
export function proSmsAccepted(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const result = payload as Record<string, unknown>;
  return result.ok === true && result.sent === true && typeof result.message_sid === 'string' && result.message_sid.length > 0;
}

/** Only the owner's exact destination is routed into digests. */
export function ownerSmsHeld(phone: string, ownerPhone: string, channel?: string, purpose: MessagePurpose = 'admin_alert'): boolean {
  return adminDigestHeld(purpose, phone === OWNER_ALERT_PHONE && phone === ownerPhone, channel);
}

export function smsDigestHeld(payload: Record<string, unknown>): boolean {
  return payload.ok === true && payload.sent === false && payload.held_for_digest === true;
}