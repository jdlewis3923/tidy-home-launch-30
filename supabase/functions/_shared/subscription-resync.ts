/** A member action must wait for all schedule mirrors, not silently accept a failed push. */
export async function resyncSubscription(subscriptionId: string, allowTest = false): Promise<unknown> {
  const response = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/jobber-sync`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'sync_subscription', subscription_id: subscriptionId, allow_test: allowTest }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Schedule sync [${response.status}]: ${text}`);
  const data = JSON.parse(text);
  if (!data.ok || data.result?.errors?.length) throw new Error(`Schedule sync: ${JSON.stringify(data)}`);
  return data.result;
}