export class ProviderThrottleError extends Error {
  retryAfterMs: number;
  constructor(message: string, retryAfterMs: number) {
    super(message);
    this.name = 'ProviderThrottleError';
    this.retryAfterMs = Math.max(1000, Math.ceil(retryAfterMs));
  }
}

/** Retry-After may be delta seconds or an HTTP date. */
export function retryAfterMs(value: string | null, now = Date.now()): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds * 1000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now) : null;
}

export function exponentialBackoffMs(attempt: number, baseMs = 2000, capMs = 20000): number {
  return Math.min(capMs, baseMs * 2 ** Math.max(0, attempt));
}

/** Long waits belong to the durable queue, not an edge invocation. */
export function throttleError(message: string, waitMs: number, maxInlineMs = 20000): ProviderThrottleError {
  return new ProviderThrottleError(message, Math.max(1000, waitMs || maxInlineMs));
}
