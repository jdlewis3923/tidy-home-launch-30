import { expect, it } from 'vitest';
import { onsiteAddonAssignment, onsiteAddonWindow } from '../../supabase/functions/_shared/onsite-addon-rules';
it('requires the assigned or team Pro for on-site add-ons',()=>{
  expect(onsiteAddonAssignment(12,[],12)).toBe(true);
  expect(onsiteAddonAssignment(12,[14],14)).toBe(true);
  expect(onsiteAddonAssignment(12,[14],99)).toBe(false);
  expect(onsiteAddonAssignment(null,[],null)).toBe(false);
});
it('protects access outside the actual visit window',()=>{
  expect(onsiteAddonWindow('2026-12-04T14:00:00Z','2026-12-04T16:00:00Z',Date.parse('2026-12-04T14:30:00Z'))).toBe(true);
  expect(onsiteAddonWindow('2026-12-04T14:00:00Z','2026-12-04T16:00:00Z',Date.parse('2026-12-03T14:30:00Z'))).toBe(false);
});