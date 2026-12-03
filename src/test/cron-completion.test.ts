import { expect, it } from 'vitest';
import { cronOutcome } from '../../supabase/functions/_shared/cron-outcome';
import { scheduledJobIdentity } from '../../supabase/functions/_shared/cron-job-identity';
it('HTTP 200 with a failed body is failed, never healthy', () => {
  expect(cronOutcome(200, { ok: false })).toBe('failed');
  expect(cronOutcome(200, { error: 'provider failed' })).toBe('failed');
});
it('records the established photo retry job, but never public applications or admin probes', () => {
  expect(scheduledJobIdentity('pro-application', { action: 'retry_photos' }, true)).toBe('pro-photos-retry-hourly');
  expect(scheduledJobIdentity('pro-application', { action: 'submit' }, true)).toBeNull();
  expect(scheduledJobIdentity('pro-application', { action: 'retry_photos' }, false)).toBeNull();
});
it('keeps morning and evening cron identities separate', () => {
  expect(scheduledJobIdentity('kpi-alerts', { window: 'am' }, true)).toBe('kpi-alerts-am');
  expect(scheduledJobIdentity('kpi-rollup', { window: 'pm' }, true)).toBe('kpi-rollup-pm');
  expect(scheduledJobIdentity('kpi-rollup', {}, true)).toBeNull();
});
it('only maps declared Jobber and hiring scheduled actions', () => {
  expect(scheduledJobIdentity('jobber-sync', { action: 'poll_reports' }, true)).toBe('connecteam-visit-reports-10min');
  expect(scheduledJobIdentity('jobber-sync', { action: 'create' }, true)).toBeNull();
  expect(scheduledJobIdentity('hiring-triggers', { action: 'tick' }, true)).toBe('hiring-triggers-tick');
  expect(scheduledJobIdentity('hiring-triggers', { action: 'report' }, true)).toBeNull();
});
it('successful response, skipped data, incomplete integrations and refusals remain distinct', () => {
  expect(cronOutcome(200, { ok: true })).toBe('completed');
  expect(cronOutcome(200, { ok: true, skipped: 'not configured' })).toBe('skipped');
  expect(cronOutcome(200, { ok: true, results: [{ status: 'unknown' }] })).toBe('partial');
  expect(cronOutcome(200, { ok: true, problems: ['unmatched report'] })).toBe('partial');
  expect(cronOutcome(401, {})).toBe('refused');
  expect(cronOutcome(500, {})).toBe('failed');
});
it('identifies existing operations and member scheduled calls without inventing manual completions', () => {
 expect(scheduledJobIdentity('ops-agents', {mode:'tick'}, true)).toBe('ops-agents-tick');
 expect(scheduledJobIdentity('member-ops-tick', {}, true)).toBe('member-ops-tick-daily');
 expect(scheduledJobIdentity('ops-agents', {mode:'test'}, false)).toBeNull();
});