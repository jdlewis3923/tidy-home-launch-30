import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { MEMBER_GUIDE_VERSION } from '../lib/memberGuide';
it('keeps customer and email guide versions identical', () => {
  expect(readFileSync('src/lib/memberGuide.ts', 'utf8')).toBe(readFileSync('supabase/functions/_shared/member-guide.ts', 'utf8'));
});
it('requires the current guide version in both checkout database gates', () => {
  const migration = readFileSync('drizzle/migrations/0345_visit_photo_retention_and_sharing_consent.sql', 'utf8');
  expect(MEMBER_GUIDE_VERSION).toBe('2026-12-04');
  expect(migration).toContain(`version='${MEMBER_GUIDE_VERSION}'`);
});