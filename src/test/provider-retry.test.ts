import { describe, expect, it } from 'vitest';
import { exponentialBackoffMs, ProviderThrottleError, retryAfterMs, throttleError } from '../../supabase/functions/_shared/provider-retry';

describe('provider retry timing', () => {
  it('honors Retry-After delta seconds without shortening the wait', () => {
    expect(retryAfterMs('37', 1000)).toBe(37000);
  });
  it('honors an HTTP-date Retry-After value', () => {
    const now = Date.parse('2026-12-04T13:00:00Z');
    expect(retryAfterMs('Fri, 04 Dec 2026 13:01:30 GMT', now)).toBe(90000);
  });
  it('uses bounded exponential backoff when no retry header exists', () => {
    expect(exponentialBackoffMs(0)).toBe(2000);
    expect(exponentialBackoffMs(3)).toBe(16000);
    expect(exponentialBackoffMs(8)).toBe(20000);
  });
  it('hands long waits to the durable queue', () => {
    const error = throttleError('limited', 3600000);
    expect(error).toBeInstanceOf(ProviderThrottleError);
    expect(error.retryAfterMs).toBe(3600000);
  });
});
