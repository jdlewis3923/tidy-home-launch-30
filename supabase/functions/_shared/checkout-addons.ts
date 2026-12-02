import { resolveDeepCleanLines } from './deep-clean-checkout.ts';
import { stripeMode } from './stripe-mode.ts';

/** First-visit extras are invoice items, never recurring subscription items. */
export async function firstVisitAddonLines(admin: any, stripe: any, addons: Array<{ addon_name: string; qty: number }>, services: Array<{ service: string; size: number }>) {
  const lines = await resolveDeepCleanLines(admin, stripe, addons, services);
  const ordinary = addons.filter(a => a.addon_name !== 'deep_clean');
  if (!ordinary.length) return lines;
  const { data: rows, error } = await admin.from('stripe_catalog')
    .select('addon_name,stripe_price_id,stripe_price_id_test')
    .eq('is_addon', true).eq('active', true).in('addon_name', ordinary.map(a => a.addon_name));
  if (error) throw new Error('addon_catalog_unavailable');
  for (const addon of ordinary) {
    const row = rows?.find((r: any) => r.addon_name === addon.addon_name);
    const price = stripeMode() === 'test' ? row?.stripe_price_id_test : row?.stripe_price_id;
    if (!price) throw new Error('addon_price_unavailable');
    lines.push({ price, quantity: addon.qty });
  }
  return lines;
}