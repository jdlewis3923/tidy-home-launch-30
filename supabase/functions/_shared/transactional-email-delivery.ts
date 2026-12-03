// Durable logical-message claims, independent of page mounts and browser history.
export interface DeliveryOutcome {
  sent: boolean;
  messageId?: string | null;
  reason?: string;
  status?: number;
  alreadySent?: boolean;
}
export interface EmailDeliveryStore {
  claim(key: string, recipient: string): Promise<{ claimed: boolean; state: string; token: string; messageId?: string | null }>;
  finish(key: string, token: string, state: 'accepted' | 'failed' | 'uncertain', messageId?: string | null, error?: string): Promise<void>;
}

export function reservationEmailKey(kind: 'confirm' | 'convert', id: string, email: string, assignment?: { day: string; window: string; pro: string }): string {
  const base = `reservation-${kind}:${id}:${email.trim().toLowerCase()}`;
  return assignment ? `${base}:${assignment.day}:${assignment.window}:${assignment.pro}` : base;
}

/** Only actual event identities, never time of navigation, create a new send. */
export function customerEventEmailKey(event: string, payload: Record<string, unknown>, userId?: string): string | undefined {
  const identity = event === 'welcome_signup' ? userId ?? payload.user_id
    : payload.invoice_id ?? payload.stripe_invoice_id ?? payload.visit_id ?? payload.subscription_id ?? payload.stripe_subscription_id ?? payload.idempotency_suffix;
  return typeof identity === 'string' && identity.trim() ? `customer-event:${event}:${identity}` : undefined;
}

export function restEmailDeliveryStore(url: string, serviceKey: string, doFetch: typeof fetch): EmailDeliveryStore {
  async function rpc(name: string, body: Record<string, unknown>) {
    const res = await doFetch(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST', headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`email delivery record unavailable (${res.status})`);
    return res.json();
  }
  return {
    claim: (key, recipient) => rpc('claim_transactional_email', { _key: key, _recipient: recipient }),
    finish: async (key, token, state, messageId, error) => {
      const saved = await rpc('finish_transactional_email', { _key: key, _token: token, _state: state, _message_id: messageId ?? null, _error: error ?? null });
      if (saved !== true) throw new Error('email delivery receipt was not saved');
    },
  };
}

export async function deliverEmailOnce(store: EmailDeliveryStore, key: string, recipient: string, send: (token: string) => Promise<DeliveryOutcome>): Promise<DeliveryOutcome> {
  let claim;
  try { claim = await store.claim(key, recipient.trim().toLowerCase()); }
  catch { return { sent: false, reason: 'delivery_tracking_error' }; }
  if (!claim.claimed) {
    return claim.state === 'accepted' && claim.messageId
      ? { sent: true, alreadySent: true, messageId: claim.messageId }
      : { sent: false, reason: 'delivery_pending' };
  }
  let outcome: DeliveryOutcome;
  try { outcome = await send(claim.token); }
  catch { outcome = { sent: false, reason: 'network_error' }; }
  const accepted = outcome.sent && !!outcome.messageId;
  // Ambiguous acceptance must never be retried automatically after a timeout,
  // missing provider ID or 5xx. The owner reconciles the provider receipt first.
  const uncertain = outcome.sent || outcome.reason === 'network_error' || outcome.reason === 'provider_duplicate'
    || (outcome.reason === 'http_error' && (!outcome.status || outcome.status >= 500));
  try {
    await store.finish(key, claim.token, accepted ? 'accepted' : uncertain ? 'uncertain' : 'failed', outcome.messageId, outcome.reason);
  } catch { return { sent: false, reason: 'delivery_tracking_error', messageId: outcome.messageId }; }
  return accepted || !uncertain ? outcome : { sent: false, reason: 'delivery_pending' };
}