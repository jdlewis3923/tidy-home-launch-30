import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { addonOverlapConflict, cartOverlapConflict, toggleAddonSelection, DEEP_CLEAN_INCLUDES, PER_UNIT_ADDONS } from '@/lib/addon-overlap';
import { addonQuote, type CatalogAddon } from '@/lib/deep-clean';

const read = (p: string) => readFileSync(p, 'utf8');

describe('one task, one charge', () => {
  it('blocks an included add-on after a Full Deep Clean (paid or gifted)', () => {
    for (const k of DEEP_CLEAN_INCLUDES) expect(addonOverlapConflict(k, ['deep_clean'])).toBe('addon_included_in_deep_clean');
  });
  it('blocks a Full Deep Clean after an included add-on (other direction)', () => {
    for (const k of DEEP_CLEAN_INCLUDES) expect(addonOverlapConflict('deep_clean', [k])).toBe('deep_clean_covers_selected_addon');
  });
  it('blocks a Full Deep Clean on the free quarterly upgrade visit', () => {
    expect(addonOverlapConflict('deep_clean', [], true)).toBe('deep_clean_on_quarterly_visit');
  });
  it('keeps the quarterly upgrade add-ons available (oven, fridge, windows, cabinets, baseboard scrub)', () => {
    for (const k of ['inside_oven_clean', 'inside_fridge_clean', 'interior_windows', 'inside_kitchen_cabinets', 'deep_baseboard_scrub']) expect(addonOverlapConflict(k, [], true)).toBeNull();
  });
  it('allows add-ons a Full Deep Clean does not include', () => {
    for (const k of ['interior_windows', 'inside_kitchen_cabinets', 'tile_grout_scrub', 'patio_lanai_furniture', 'garage_sweep_tidy', 'pantry_closet', 'linen_bed_making', 'dishes_sink_load']) {
      expect(addonOverlapConflict(k, ['deep_clean'])).toBeNull();
      expect(addonOverlapConflict('deep_clean', [k])).toBeNull();
    }
  });
  it('blocks the same task twice (gift + paid) but allows per-unit add-ons', () => {
    expect(addonOverlapConflict('inside_fridge_clean', ['inside_fridge_clean'])).toBe('addon_duplicate');
    expect(addonOverlapConflict('deep_clean', ['deep_clean'])).toBe('addon_duplicate');
    for (const k of PER_UNIT_ADDONS) expect(addonOverlapConflict(k, [k])).toBeNull();
  });
  it('checkout cart: rejects overlaps and repeated quantities, accepts clean carts', () => {
    expect(cartOverlapConflict([{ addon_name: 'deep_clean', qty: 1 }, { addon_name: 'inside_oven_clean', qty: 1 }])).toBe('addon_included_in_deep_clean');
    expect(cartOverlapConflict([{ addon_name: 'inside_oven_clean', qty: 1 }, { addon_name: 'deep_clean', qty: 1 }])).toBe('deep_clean_covers_selected_addon');
    expect(cartOverlapConflict([{ addon_name: 'inside_oven_clean', qty: 2 }])).toBe('addon_duplicate');
    expect(cartOverlapConflict([{ addon_name: 'tile_grout_scrub', qty: 3 }, { addon_name: 'deep_clean', qty: 1 }, { addon_name: 'interior_windows', qty: 1 }])).toBeNull();
  });
  it('checkout toggles: picking a Full Deep Clean drops what it covers; covered items cannot be re-added', () => {
    expect(toggleAddonSelection(['inside_oven_clean', 'interior_windows'], 'deep_clean')).toEqual(['interior_windows', 'deep_clean']);
    expect(toggleAddonSelection(['deep_clean'], 'inside_fridge_clean')).toEqual(['deep_clean']);
    expect(toggleAddonSelection(['deep_clean'], 'deep_clean')).toEqual([]);
  });
  it('existing entitlements unchanged: no paid Full Deep Clean quote on a quarterly visit, sized quotes intact', () => {
    const deep = { addon_key: 'deep_clean', display_name: 'Deep Clean', display_name_es: null, description_en: null, description_es: null, price_cents: 14900, services: ['cleaning'], gift_eligible: false, estate_bundle_only: false, size_prices: { 1: 14900, 2: 17900, 3: 21900, 4: 28900, 5: 38900 }, added_minutes: { 1: 90 }, pro_pay_pct: 40, lookup_key: 'deep_clean' } as CatalogAddon;
    expect(addonQuote(deep, 1, true)).toBeNull();
    expect(addonQuote(deep, 1)?.cents).toBe(14900);
    expect(addonQuote(deep, 1)?.payCents).toBe(5960);
  });
  it('database guard, Deno copy and edge functions stay in sync with these rules', () => {
    const sql = read('supabase/migrations/20261228235000_addon_overlap_guard.sql');
    for (const k of [...DEEP_CLEAN_INCLUDES, ...PER_UNIT_ADDONS]) expect(sql).toContain(`'${k}'`);
    expect(sql).toContain('BEFORE INSERT OR UPDATE OF status, visit_id, addon_key ON public.addon_attaches');
    const lib = read('src/lib/addon-overlap.ts');
    expect(read('supabase/functions/_shared/addon-overlap.ts')).toContain(lib.slice(lib.indexOf('export const DEEP_CLEAN_KEY')));
    const attach = read('supabase/functions/attach-addon-to-visit/index.ts');
    expect(attach.indexOf("rpc('addon_overlap_conflict'")).toBeGreaterThan(0);
    expect(attach.indexOf("rpc('addon_overlap_conflict'")).toBeLessThan(attach.indexOf('https://api.stripe.com/v1/invoiceitems'));
    const respond = read('supabase/functions/addon-request-respond/index.ts');
    expect(respond.indexOf("rpc('addon_overlap_conflict'")).toBeGreaterThan(0);
    expect(respond.indexOf("rpc('addon_overlap_conflict'")).toBeLessThan(respond.indexOf('paymentIntentId'));
    expect(read('supabase/functions/request-addon/index.ts')).toContain("rpc('addon_overlap_conflict'");
    expect(read('supabase/functions/stripe-create-checkout/index.ts')).toContain('cartOverlapConflict(input.addons)');
  });
});
