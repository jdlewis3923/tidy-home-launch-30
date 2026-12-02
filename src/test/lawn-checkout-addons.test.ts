import { describe, expect, it } from 'vitest';
import { addonQuote, type CatalogAddon } from '../lib/deep-clean';
import { calculatePricing, defaultState } from '../lib/dashboard-pricing';
import { ADDON_CATALOG } from '../lib/addon-catalog';
describe('First-visit lawn add-ons', () => {
  it.each([
    ['weed_removal',45], ['leaf_debris_cleanup',55], ['bed_edge_reset',65],
    ['exterior_windows_screens',85], ['driveway_pressure_wash',150],
  ])('%s has the approved one-time price %i', (key, expected) => {
    const item = ADDON_CATALOG.find(a => a.key === key);
    expect(item?.price).toBe(expected);
    const row = { addon_key:key,price_cents:(item?.price ?? 0)*100,estate_bundle_only:false,pro_pay_pct:0,added_minutes:null } as CatalogAddon;
    expect(addonQuote(row,null)?.cents).toBe(expected*100);
    const base = {...defaultState,services:['lawn'] as Array<'lawn'>,frequencies:{lawn:'monthly' as const},lawnChoice:'small' as const};
    const quote = calculatePricing({...base,addOns:[key],addonPrices:{[key]:item?.price ?? 0}});
    expect(quote.ongoing).toBe(45);
    expect(quote.firstMonth).toBe(45+expected);
  });
});