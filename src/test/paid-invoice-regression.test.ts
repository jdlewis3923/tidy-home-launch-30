import { describe, expect, it } from 'vitest';
import { ownerRefundCandidate, persistPaidInvoice } from '../../supabase/functions/_shared/paid-invoice';
describe('paid invoice persistence', () => {
 it('rejects subscription-trigger failures rather than marking a paid callback processed', async () => {
  await expect(persistPaidInvoice(async()=>({error:{message:'record "new" has no field "credited_at"'}}))).rejects.toThrow('paid invoice write failed');
 });
 it('accepts a persisted $45 paid invoice', async () => {
  const invoices:number[]=[];
  await persistPaidInvoice(async()=>{invoices.push(4500);return {error:null};});
  expect(invoices).toEqual([4500]);
 });
});
describe('owner-approved $45 test refund boundary',()=>{
 const full={livemode:true,refunded:true,amount:4500,amount_refunded:4500,currency:'usd'};
 it('accepts the full live $45 refund for further exact invoice verification',()=>expect(ownerRefundCandidate(full)).toBe(true));
 it('never releases on a partial refund',()=>expect(ownerRefundCandidate({...full,amount_refunded:1000})).toBe(false));
 it('never releases on a test-mode event',()=>expect(ownerRefundCandidate({...full,livemode:false})).toBe(false));
 it('never releases on another charge amount',()=>expect(ownerRefundCandidate({...full,amount:15900,amount_refunded:15900})).toBe(false));
});
