import { vendorFetch } from './http.ts';
/** A member action must wait for all schedule mirrors, not silently accept a failed push. */
export async function resyncSubscription(subscriptionId: string, allowTest = false, skipConnecteam = false): Promise<unknown> {
  const response = await vendorFetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/jobber-sync`, {
    method: 'POST', timeoutMs: 140_000,
    headers: { Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'sync_subscription', subscription_id: subscriptionId, allow_test: allowTest, skip_connecteam: allowTest && skipConnecteam }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Schedule sync [${response.status}]: ${text}`);
  const data = JSON.parse(text);
  if (!data.ok || data.result?.errors?.length) throw new Error(`Schedule sync: ${JSON.stringify(data)}`);
  return data.result;
}