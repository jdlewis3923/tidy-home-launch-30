export function safeWebhookProbe(event: { livemode?: boolean; type?: string; data?: { object?: { status?: string; metadata?: { purpose?: string } } } }): boolean {
  return event.livemode === true && event.type === 'payment_intent.created'
    && event.data?.object?.metadata?.purpose === 'live_key_proof'
    && event.data.object.status === 'requires_payment_method';
}