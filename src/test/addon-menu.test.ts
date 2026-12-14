import { describe, expect, it } from 'vitest';
import { ADDON_CATALOG, GIFT_ELIGIBLE_ADDONS, addonPriceForSize, addonPriceLabel, addonProPay } from '@/lib/addon-catalog';
import { addonQuote, type CatalogAddon } from '@/lib/deep-clean';

const cleaning = ADDON_CATALOG.filter(a => a.service === 'cleaning');
const by = (key: string) => { const a = ADDON_CATALOG.find(x => x.key === key); if (!a) throw new Error(key); return a; };

describe('Dec 8 cleaning add-on menu', () => {
  it.each([['inside_oven_clean', 45], ['inside_fridge_clean', 35], ['inside_kitchen_cabinets', 50], ['patio_lanai_furniture', 55], ['garage_sweep_tidy', 65], ['pantry_closet', 75], ['linen_bed_making', 25], ['dishes_sink_load', 25], ['tile_grout_scrub', 45]])('%s is a flat $%i', (key, price) => {
    expect(by(key).price).toBe(price);
    expect(by(key).sizePrices).toBeUndefined();
    expect(addonPriceForSize(by(key), 4)).toBe(price);
  });
  it.each([
    ['interior_windows', [55, 75, 100, 140]], ['blinds_shutters', [55, 70, 90, 125]], ['deep_baseboard_scrub', [35, 45, 60, 85]],
    ['wall_door_spots', [45, 60, 80, 110]], ['fans_fixtures', [45, 55, 70, 95]],
  ] as const)('%s steps up by home size and Estate Plus is Estate x 1.5', (key, prices) => {
    expect([1, 2, 3, 4].map(size => addonPriceForSize(by(key), size))).toEqual([...prices]);
    expect(addonPriceForSize(by(key), 5)).toBe(prices[3] * 1.5);
    expect(by(key).price).toBe(prices[0]); // Size 1 is the price customers have already seen
    expect(addonPriceLabel(by(key))).toBe(`from $${prices[0]}`);
    expect(addonPriceLabel(by(key), true)).toBe(`desde $${prices[0]}`);
  });
  it('Pro pay is 40% of the member price at every size', () => {
    expect([1, 2, 3, 4, 5].map(size => addonProPay(by('interior_windows'), size))).toEqual([22, 30, 40, 56, 84]);
    expect(addonProPay(by('tile_grout_scrub'))).toBe(18);
  });
  it('the free monthly add-on list is the owner\'s seven (laundry removed Dec 14)', () => {
    expect(GIFT_ELIGIBLE_ADDONS.filter(a => a.service === 'cleaning').map(a => a.key).sort()).toEqual(
      ['deep_baseboard_scrub', 'dishes_sink_load', 'inside_fridge_clean', 'inside_kitchen_cabinets', 'inside_oven_clean', 'linen_bed_making', 'tile_grout_scrub']);
  });
  it('has fourteen cleaning add-ons and no retired names (laundry removed Dec 14)', () => {
    expect(cleaning).toHaveLength(14);
    expect(cleaning.some(a => /laundry/i.test(a.name))).toBe(false);
    expect(cleaning.some(a => /Linen & Bed Making|Fans & Fixtures|Wall & Door Spots/.test(a.name))).toBe(false);
  });
});

describe('members see their own-size price', () => {
  const row = { addon_key: 'interior_windows', display_name: 'Interior Windows', display_name_es: null, description_en: null, description_es: null, price_cents: 5500, services: ['cleaning'], gift_eligible: false,
    estate_bundle_only: false, size_prices: { 1: 5500, 2: 7500, 3: 10000, 4: 14000, 5: 21000 }, added_minutes: {}, pro_pay_pct: 40, lookup_key: 'addon_interior_windows' } as CatalogAddon;
  it.each([[1, 5500, 2200], [2, 7500, 3000], [3, 10000, 4000], [4, 14000, 5600], [5, 21000, 8400]])('size %i pays $%i cents, Pro %i', (size, cents, payCents) => {
    expect(addonQuote(row, size)).toMatchObject({ cents, payCents });
  });
  it('with no home size yet shows the Size 1 price', () => expect(addonQuote(row, null)?.cents).toBe(5500));
  it('Estate homes can book sized add-ons on their own', () => expect(addonQuote(row, 4)).not.toBeNull());
  it('a flat add-on ignores home size', () => expect(addonQuote({ ...row, addon_key: 'inside_oven_clean', price_cents: 4500, size_prices: {} }, 4)?.cents).toBe(4500));
});
