import { describe, expect, it } from 'vitest';
import { shouldAlertJobberAction } from '../../supabase/functions/_shared/jobber-alert-policy';

describe('Jobber owner-alert policy', () => {
  it.each(['inspect_connecteam', 'seed_checklists', 'refresh_notes', 'test_shift_notes', 'audit_matrix'])('keeps %s quiet', (action) => {
    expect(shouldAlertJobberAction(action)).toBe(false);
  });

  it('retains alerts for real synchronization failures', () => {
    expect(shouldAlertJobberAction('reconcile')).toBe(true);
    expect(shouldAlertJobberAction('sync_visit')).toBe(true);
  });
});
