import { deliverEmailOnce, type EmailDeliveryStore } from './transactional-email-delivery.ts';

/** Browser actions and regenerated invite tokens never create a new message. */
export function canonicalSmsKey(key: string): string {
  if (/^reservation_(confirm|convert):/.test(key)) return key.split(':').slice(0, 2).join(':');
  return key;
}

export function smsDeliveryStore(admin: { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> }): EmailDeliveryStore {
  return {
    claim: async (key) => {
      const { data, error } = await admin.rpc('claim_transactional_sms', { _key: key });
      if (error || !data) throw new Error('SMS delivery claim unavailable');
      return data;
    },
    finish: async (key, token, state, messageId, errorMessage) => {
      const { data, error } = await admin.rpc('finish_transactional_sms', { _key: key, _token: token, _state: state, _message_id: messageId ?? null, _error: errorMessage ?? null });
      if (error || data !== true) throw new Error('SMS receipt not saved');
    },
  };
}

export async function deliverSmsOnce(store: EmailDeliveryStore, key: string, send: () => Promise<{ sent: true; message_sid: string | null; status: string | null }>) {
  let providerStatus: string | null = null;
  const outcome = await deliverEmailOnce(store, key, '', async () => {
    try {
      const result = await send();
      providerStatus = result.status;
      return { sent: result.sent, messageId: result.message_sid };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown error';
      const status = Number(/^twilio (\d{3}):/.exec(message)?.[1]);
      // Only a definite provider rejection is retryable. Timeouts/5xx need receipts.
      return { sent: false, reason: status ? 'http_error' : 'network_error', status: status || undefined };
    }
  });
  return { ok: outcome.sent, ...outcome, message_sid: outcome.messageId ?? null, status: providerStatus };
}