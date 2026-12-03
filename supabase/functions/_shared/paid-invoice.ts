/** An accepted payment event must not be recorded as processed while its invoice is absent. */
export async function persistPaidInvoice(write: () => PromiseLike<{ error: { message: string } | null }>): Promise<void> {
 const { error } = await write();
 if (error) throw new Error(`paid invoice write failed: ${error.message}`);
}
export function ownerRefundCandidate(charge: { livemode?: boolean; refunded?: boolean; amount?: number; amount_refunded?: number; currency?: string }): boolean {
 return charge.livemode === true && charge.refunded === true && charge.amount === 4500 && charge.amount_refunded === 4500 && charge.currency === 'usd';
}
