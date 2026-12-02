import { describe, expect, it, vi, afterEach } from 'vitest';
import { firstVisitAddonLines } from '../../supabase/functions/_shared/checkout-addons';
declare global { var Deno: { env: { get(name: string): string | undefined } }; }
afterEach(() => vi.unstubAllGlobals());
describe('First-visit invoice items', () => {
  it('uses live add-on price IDs only as invoice lines', async () => {
    vi.stubGlobal('Deno', {env:{get:()=>'live'}});
    const query = { select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),in:vi.fn().mockResolvedValue({data:[{addon_name:'weed_removal',stripe_price_id:'price_live_weed',stripe_price_id_test:'price_test_weed'}],error:null}) };
    const admin = {from:vi.fn().mockReturnValue(query)};
    expect(await firstVisitAddonLines(admin, {}, [{addon_name:'weed_removal',qty:1}], [{service:'lawn',size:1}])).toEqual([{price:'price_live_weed',quantity:1}]);
    expect(query.eq).toHaveBeenCalledWith('active',true);
  });
  it('refuses an add-on with no active price instead of silently dropping it', async () => {
    vi.stubGlobal('Deno', {env:{get:()=>'live'}});
    const query = {select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),in:vi.fn().mockResolvedValue({data:[],error:null})};
    await expect(firstVisitAddonLines({from:()=>query},{},[{addon_name:'weed_removal',qty:1}],[{service:'lawn',size:1}])).rejects.toThrow('addon_price_unavailable');
  });
});