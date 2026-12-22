import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { MEMBER_GUIDE_VERSION } from '../lib/memberGuide';
it('keeps customer and email guide versions identical', () => {
  expect(readFileSync('src/lib/memberGuide.ts', 'utf8')).toBe(readFileSync('supabase/functions/_shared/member-guide.ts', 'utf8'));
});
it('requires the current guide version in both checkout database gates', () => {
  // The gate accepts the Dec 4 revision too, so the site published before the Dec 21 revision keeps working until it is republished.
  const migration = readFileSync('drizzle/migrations/0427_member_guide_gate_accepts_both_revisions.sql', 'utf8');
  expect(MEMBER_GUIDE_VERSION).toBe('2026-12-21');
  expect(migration).toContain(`'${MEMBER_GUIDE_VERSION}'`);
});
it('says nothing is charged until after the first visit, in both languages', () => {
  const guide = readFileSync('src/lib/memberGuide.ts', 'utf8');
  expect(guide).toContain('Nothing is charged until after your first visit.');
  expect(guide).toContain('No se cobra nada hasta después de tu primera visita.');
  expect(guide).not.toMatch(/charged when you confirm|se cobra al confirmar/);
});