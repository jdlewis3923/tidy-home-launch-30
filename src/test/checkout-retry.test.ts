import { describe, expect, it } from 'vitest';
import { samePendingCheckout, stableCheckoutMetadata, checkoutSnapshotId } from '../../supabase/functions/_shared/checkout-retry';
const meta = {user_id:'owner-test',services_json:'[{"service":"lawn","size":1,"frequency":"monthly"}]',addons_json:'[]',zip:'33156',billing_period:'monthly'};
const pending = {status:'incomplete',metadata:meta,items:{data:[{price:{id:'test_lawn_45'},quantity:1}]}};
describe('Stripe checkout retries', () => {
  it('reuses the exact unpaid $45 lawn cart instead of creating another subscription', () => {
    expect(samePendingCheckout(pending,'owner-test',[{price:'test_lawn_45',quantity:1}],meta)).toBe(true);
    expect(samePendingCheckout({...pending,status:'active'},'owner-test',[{price:'test_lawn_45'}],meta)).toBe(false);
    expect(samePendingCheckout(pending,'different-member',[{price:'test_lawn_45'}],meta)).toBe(false);
  });
  it('does not reuse changed prices or first-visit extras', () => {
    expect(samePendingCheckout(pending,'owner-test',[{price:'test_lawn_65'}],meta)).toBe(false);
    expect(samePendingCheckout(pending,'owner-test',[{price:'test_lawn_45'}],{...meta,addons_json:'[{"addon_name":"weed_removal","qty":1}]'})).toBe(false);
  });
  it('removes the changing timestamp and snapshot from the stable Stripe fingerprint', () => {
    expect(stableCheckoutMetadata({...meta,signed_up_at:'first',plan_lines_id:'one'})).toEqual(stableCheckoutMetadata({...meta,signed_up_at:'second',plan_lines_id:'two'}));
    expect(checkoutSnapshotId('0123456789abcdef0123456789abcdef0123456789abcdef')).toBe('01234567-89ab-4def-8123-456789abcdef');
  });
});