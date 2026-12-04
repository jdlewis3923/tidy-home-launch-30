import { resyncSubscription } from './subscription-resync.ts';

/** Persist the payment hold first; provider failure remains retryable and never claims a complete transition. */
export async function transitionPaymentSchedule(
  db: { rpc: (name: string, args: Record<string, unknown>) => Promise<{ error: unknown }> },
  subscriptionId: string,
  hold: boolean,
  isTest: boolean,
  resync: (id: string, allowTest: boolean) => Promise<unknown> = resyncSubscription,
) {
  const { error } = await db.rpc('set_payment_schedule_hold', { _subscription: subscriptionId, _hold: hold });
  if (error) throw error;
  await resync(subscriptionId, isTest);
}
