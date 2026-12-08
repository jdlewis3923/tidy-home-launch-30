import { describe, expect, it } from 'vitest';
import { gapPassed, isConnecteamQuotaError, jobberActionPriority, PAPERWORK_MIN_GAP_MS, quotaDecision, quotaMessage, recordCall, reserveFor, shouldPollReports, type CtQuota } from '../../supabase/functions/_shared/connecteam-budget';

const now = Date.parse('2026-12-08T13:00:00Z');
const quota = (remaining: number): CtQuota => ({ limit: 100, remaining, reset_at: '2026-12-09T00:00:00.000Z', updated_at: '2026-12-08T12:00:00.000Z', calls: {} });

describe('Connecteam daily call budget', () => {
  it('stops every call, without retrying, until the reset once the day is spent', () => {
    const gate = quotaDecision(quota(0), 'critical', now);
    expect(gate).toMatchObject({ allow: false, reason: 'daily_limit', resetAt: '2026-12-09T00:00:00.000Z', waitMs: 11 * 3600000 });
    expect(isConnecteamQuotaError(new Error(quotaMessage(gate as never)))).toBe(true);
  });

  it('keeps a reserve that only visit work may spend', () => {
    expect(reserveFor(100)).toBe(60);
    expect(quotaDecision(quota(61), 'background', now).allow).toBe(true);
    expect(quotaDecision(quota(60), 'background', now)).toMatchObject({ allow: false, reason: 'reserved' });
    expect(quotaDecision(quota(1), 'critical', now).allow).toBe(true);
  });

  it('starts fresh after the reset time and when nothing is known', () => {
    expect(quotaDecision(quota(0), 'critical', Date.parse('2026-12-09T00:00:01Z')).allow).toBe(true);
    expect(quotaDecision(null, 'background', now).allow).toBe(true);
  });

  it('records who used the calls and trusts Connecteam for what is left', () => {
    const one = recordCall(null, 'poll_reports', { limit: 100, remaining: 99, resetSec: 1796774400, counted: true }, now)!;
    expect(one).toMatchObject({ limit: 100, remaining: 99, calls: { poll_reports: 1 } });
    const two = recordCall(one, 'paperwork:sync', { limit: null, remaining: null, resetSec: null, counted: true }, now)!;
    expect(two).toMatchObject({ remaining: 98, calls: { poll_reports: 1, 'paperwork:sync': 1 } });
    const refused = recordCall(two, 'poll_reports', { limit: 100, remaining: 0, resetSec: 1796774400, counted: false }, now)!;
    expect(refused).toMatchObject({ remaining: 0, calls: { poll_reports: 1, 'paperwork:sync': 1 } });
    const nextDay = recordCall(refused, 'poll_reports', { limit: 100, remaining: 99, resetSec: 1796774400 + 86400, counted: true }, now + 86400000)!;
    expect(nextDay.calls).toEqual({ poll_reports: 1 });
  });

  it('polls Visit Reports every run while a started visit waits, otherwise every six hours', () => {
    expect(shouldPollReports({ awaiting: 1, lastPolledAt: new Date(now - 60000).toISOString(), now })).toBe(true);
    expect(shouldPollReports({ awaiting: 0, lastPolledAt: new Date(now - 5 * 3600000).toISOString(), now })).toBe(false);
    expect(shouldPollReports({ awaiting: 0, lastPolledAt: new Date(now - 6 * 3600000).toISOString(), now })).toBe(true);
    expect(shouldPollReports({ awaiting: 0, lastPolledAt: null, now })).toBe(true);
  });

  it('runs the scheduled paperwork sync every two hours at most', () => {
    expect(gapPassed(new Date(now - PAPERWORK_MIN_GAP_MS + 1000).toISOString(), now, PAPERWORK_MIN_GAP_MS)).toBe(false);
    expect(gapPassed(new Date(now - PAPERWORK_MIN_GAP_MS).toISOString(), now, PAPERWORK_MIN_GAP_MS)).toBe(true);
  });

  it('treats tests and audits as background, visit work and test clean-up as critical', () => {
    for (const action of ['audit_acceptance_worker', 'test_e2e', 'ct_readback', 'sweep_qa_shifts']) expect(jobberActionPriority(action)).toBe('background');
    for (const action of ['poll_reports', 'sync_visit', 'move_visit', 'audit_cleanup_shift']) expect(jobberActionPriority(action)).toBe('critical');
  });
});
