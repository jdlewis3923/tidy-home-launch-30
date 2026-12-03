import { expect, it } from 'vitest';
import { cronOutcome } from '../../supabase/functions/_shared/cron-outcome';
it('HTTP 200 with a failed body is failed, never healthy', () => {
  expect(cronOutcome(200, { ok: false })).toBe('failed');
  expect(cronOutcome(200, { error: 'provider failed' })).toBe('failed');
});
it('successful response, skipped data, incomplete integrations and refusals remain distinct', () => {
  expect(cronOutcome(200, { ok: true })).toBe('completed');
  expect(cronOutcome(200, { ok: true, skipped: 'not configured' })).toBe('skipped');
  expect(cronOutcome(200, { ok: true, results: [{ status: 'unknown' }] })).toBe('partial');
  expect(cronOutcome(200, { ok: true, problems: ['unmatched report'] })).toBe('partial');
  expect(cronOutcome(401, {})).toBe('refused');
  expect(cronOutcome(500, {})).toBe('failed');
});