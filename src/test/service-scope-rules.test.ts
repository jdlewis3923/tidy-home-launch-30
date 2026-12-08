import { describe, expect, it } from 'vitest';
import source from './fixtures/service-scope-2026-12-08.json';
import { scopeChecklistItems, type ScopeRow } from '../lib/serviceScope';
import { CAR_CARE_DRAFT_PAY, buildCarCareICADraft } from '../lib/car-care-ica';
import { SHINE_FULL_DETAIL, SHINE_MAINTENANCE_WASH, LAWN_INCLUDED, CLEANING_INCLUDED } from '../lib/pricing-canon';
import { socialGiftExamples } from '../lib/socialCampaign';

const rows = source as ScopeRow[];
describe('scope work boundaries', () => {
  it('requires all wash work plus exactly six additional full-detail items', () => {
    const wash = scopeChecklistItems(rows, 'detailing', 'maintenance_wash');
    const detail = scopeChecklistItems(rows, 'detailing', 'full_detail');
    expect(wash).toHaveLength(10);
    expect(detail).toHaveLength(16);
    expect(detail.filter(item => item.key.startsWith('scope:car_detail:'))).toHaveLength(6);
    expect(detail.map(item => item.key)).toEqual(expect.arrayContaining(wash.map(item => item.key)));
  });
  it('never promotes paid car add-ons into required included work', () => {
    const detail = scopeChecklistItems(rows, 'detailing', 'full_detail');
    const paidKeys = rows.filter(row => row.service === 'car_detail' && row.section === 'add_on')
      .map(row => `scope:${row.service}:${row.sort_order}`);
    expect(paidKeys.length).toBeGreaterThan(0);
    expect(detail.filter(item => paidKeys.includes(item.key))).toHaveLength(0);
  });
  it('keeps quarterly deeper work out of a standard cleaning visit', () => {
    expect(scopeChecklistItems(rows, 'cleaning', 'standard')).toHaveLength(4);
    expect(scopeChecklistItems(rows, 'cleaning', 'quarterly_deep_clean')).toHaveLength(10);
    expect(scopeChecklistItems(rows, 'cleaning', 'standard').some(item => item.key.startsWith('scope:cleaning_deep_clean:'))).toBe(false);
  });
  it('uses every canonical lawn included item and no paid lawn add-on', () => {
    expect(scopeChecklistItems(rows, 'lawn', 'standard')).toHaveLength(8);
    expect(scopeChecklistItems(rows, 'lawn', 'standard').every(item => rows.some(row => row.section === 'included' && item.key === `scope:${row.service}:${row.sort_order}`))).toBe(true);
  });
  it('keeps compatibility inclusion exports equal to the authoritative scope rules', () => {
    for (const [service, actual] of [['car_detail', SHINE_FULL_DETAIL], ['car_wash', SHINE_MAINTENANCE_WASH], ['lawn', LAWN_INCLUDED], ['cleaning', CLEANING_INCLUDED]] as const) {
      expect(actual).toEqual(rows.filter(row => row.active && row.service === service && row.section === 'included').map(row => row.text_en));
    }
  });
});
describe('Dec 8 scope: included is what a customer pictures', () => {
  const text = (service: string, section: string) => rows.filter(r => r.active && r.service === service && r.section === section).map(r => r.text_en).join(' | ');
  it.each(['baseboards dusted and wiped', 'ceiling fan blades dusted with an extension duster (no ladder)', 'blinds dusted', 'mirrors and glass tabletops', 'sliding glass door glass spot-cleaned', 'fingerprints and visible marks spot-cleaned on doors, door frames and around switches', 'window sills', 'picture frames', 'lamps', 'TVs and electronics (dry dust)', 'stairs and stair rails', 'sofa cushions straightened', 'linens changed when a fresh set is left on the bed'])('every clean includes %s', item => {
    expect(text('cleaning', 'included')).toContain(item);
  });
  it('laundry and dishes stay out of the base visit but are bookable', () => {
    expect(text('cleaning', 'not_included')).toContain('Laundry and dishes; both are available as add-ons');
    expect(text('cleaning', 'add_on')).toContain('Laundry: wash, dry & fold, one load $30');
    expect(text('cleaning', 'add_on')).toContain('Dishes: wash, dry & put away, one sink load $25');
  });
  it('the linen contradiction is gone', () => {
    expect(rows.some(r => r.active && /Linen Change|Fans\/Fixtures|Wall\/Door Wipe/.test(r.text_en))).toBe(false);
    expect(text('cleaning', 'add_on')).toContain('Linen Wash & Dry (wash, dry, remake one bed) $25');
  });
  it('lawn mulches light leaves and the leaf add-on is clearly extra', () => {
    expect(text('lawn', 'included')).toContain('Light leaves on the lawn are mulched in with every cut.');
    expect(text('lawn', 'add_on')).toContain('Leaf & Debris Cleanup — beds and heavy buildup $55');
  });
  it('holds one current row per item, with no car or lawn word for "jardín"', () => {
    const keys = rows.map(r => `${r.service}|${r.section}|${r.text_en}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(rows.every(r => r.active)).toBe(true);
    expect(rows.filter(r => r.service === 'lawn').some(r => /jardín|césped/i.test(r.text_es))).toBe(false);
  });
});
describe('founding gift examples', () => {
  it('uses only eligible gifts at $55 or under', () => {
    const examples = socialGiftExamples();
    expect(examples).toHaveLength(4);
    expect(examples.every(addon => addon.price <= 55 && addon.giftEligible)).toBe(true);
    expect(examples.find(addon => addon.key === 'clay_bar_ceramic_coat')).toBeUndefined();
    expect(examples.find(addon => addon.key === 'bed_edge_reset')).toBeUndefined();
    const leaf = examples.find(addon => addon.key === 'leaf_debris_cleanup');
    if (!leaf) throw new Error('Expected the $55 replacement gift');
    expect(leaf.price).toBe(55);
    expect(socialGiftExamples([{ ...leaf, price: 56 }])).toEqual([]);
  });
});
describe('unsent Car Care ICA', () => {
  const base = 'INDEPENDENT CONTRACTOR AGREEMENT — LAWN CARE PRO Service: Lawn Care SCHEDULE A — PAY old SCHEDULE B — SERVICE SCOPE old';
  it('uses the exact approved wash pay', () => {
    expect(CAR_CARE_DRAFT_PAY.wash).toEqual([22, 26, 34]);
  });
  it('uses the exact approved full-detail pay', () => {
    expect(CAR_CARE_DRAFT_PAY.fullDetail).toEqual([100, 115, 160]);
  });
  it('pays 40 percent on authorized add-ons', () => {
    expect(CAR_CARE_DRAFT_PAY.addonPercent).toBe(40);
  });
  it('saves a draft outside automatic template issuance', () => {
    const draft = buildCarCareICADraft(base, rows);
    expect(draft.is_current).toBe(false);
    expect(draft.service).toBe('detailing');
  });
  it('refuses to generate an agreement without both current car scopes', () => {
    expect(() => buildCarCareICADraft(base, rows.filter(row => row.service !== 'car_detail'))).toThrow();
  });
});