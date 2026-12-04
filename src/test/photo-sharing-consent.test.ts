import { expect, it } from 'vitest';
import { photoSharingAllowed } from '../../supabase/functions/_shared/photo-sharing-consent';
it('requires explicit current consent before Google posting', () => {
  expect(photoSharingAllowed(false, null)).toBe(false);
  expect(photoSharingAllowed(true, null)).toBe(false);
  expect(photoSharingAllowed(true, { granted: true, version: '2026-12-04' })).toBe(true);
});
it('revoking consent prevents future Google posting', () => {
  expect(photoSharingAllowed(true, { granted: false, version: '2026-12-04' })).toBe(false);
  expect(photoSharingAllowed(false, { granted: true, version: '2026-12-04' })).toBe(false);
});