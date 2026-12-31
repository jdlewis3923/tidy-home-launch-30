import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ensureReadinessRecord, readinessService } from '../../supabase/functions/_shared/hire-readiness';

const migration = readFileSync('drizzle/migrations/0447_hire_readiness_assignment_guards.sql', 'utf8').replace(/\s+/g, ' ');

describe('website/Connecteam hire readiness', () => {
  it('links a real hire through the transactional helper with normalized contact and service', async () => {
    const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
    const db = { rpc: async (name: string, args: Record<string, unknown>) => { calls.push({ name, args }); return { data: 'applicant-1', error: null }; } };
    const app = { is_test: false, service: 'car', prefill: { first_name: 'Ava', last_name: 'Lopez', email: ' [REDACTED] ' }, answers: {} };
    await expect(ensureReadinessRecord(db, app, 12345, '+13055550100')).resolves.toEqual({ applicant_id: 'applicant-1' });
    expect(calls).toEqual([{ name: 'ensure_hire_readiness', args: { _connecteam_user_id: 12345, _first_name: 'Ava', _last_name: 'Lopez', _email: '[REDACTED]', _phone: '+13055550100', _service: 'car_care' } }]);
    expect(readinessService('cleaning')).toBe('cleaning');
    expect(readinessService('lawn')).toBe('lawn');
  });

  it('skips test applications and never calls a sender or stage advance', async () => {
    let called = false;
    const db = { rpc: async () => { called = true; return { data: null, error: null }; } };
    await expect(ensureReadinessRecord(db, { is_test: true }, 12345, '+13055550100')).resolves.toEqual({ skipped: 'is_test' });
    expect(called).toBe(false);
    expect(migration).toContain("set_config('tidy.pipeline_move', 'on', true)");
    expect(migration).toContain("archive_reason = 'Readiness record for website/Connecteam hire — no automated candidate messages'");
    expect(migration).toContain('UPDATE public.pro_pay_profiles SET applicant_id = _applicant');
    expect(migration).not.toContain('sequence-advance');
  });

  it('sets safer defaults without rewriting existing applicants', () => {
    expect(migration).toContain('available_minutes_week SET DEFAULT 0');
    expect(migration).toContain("badge_status SET DEFAULT 'not_issued'");
    expect(migration).not.toMatch(/UPDATE public\.applicants/i);
  });
});

describe('Jobber owner-ready assignment regression', () => {
  it('requires owner sign-off on the linked non-test applicant and preserves the test-visit override', () => {
    expect(migration).toContain('JOIN public.applicants readiness ON readiness.id=pp.applicant_id');
    expect(migration).toContain('AND NOT readiness.is_test_row');
    expect(migration).toContain("AND NULLIF(readiness.gate_confirmations->>'owner_ready_at','') IS NOT NULL");
    expect(migration).toContain('IF v.is_test THEN chosen:=31157330');
    expect(migration).toContain('AND pp.paperwork_complete');
    expect(migration).toContain('AND cardinality(p.assignment_blockers)=0');
  });
});
