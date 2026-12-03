export function webhookSigningSecrets(test?: string, primary?: string, live?: string): string[] {
  return [...new Set([test, primary, live].filter((value): value is string => !!value?.trim()))];
}

export async function verifyWebhookWithSecrets<T>(
  secrets: string[], verify: (secret: string) => Promise<T>,
): Promise<{ event: T | null; reason: string | null }> {
  let reason = 'No webhook signing secret configured';
  for (const secret of secrets) {
    try { return { event: await verify(secret), reason: null }; }
    catch (error) {
      // Stripe may append request content to its error; do not log payloads or signing keys.
      reason = (error instanceof Error ? error.message : 'Signature verification failed')
        .split('\n')[0].replace(/whsec_[A-Za-z0-9]+/g, '[redacted]').slice(0, 500);
    }
  }
  return { event: null, reason };
}

export function signatureFailureLog(reason: string) {
  return { source: 'internal', event: 'stripe-webhook.signature_verification_failed',
    status: 'error', error_message: reason, detail: { function: 'stripe-webhook' } };
}