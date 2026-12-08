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
  const cleaningSize = services.find(s => s.service === 'cleaning')?.size;
  const { data: sizedRows } = await admin.from('addon_catalog').select('addon_key,size_prices,price_cents,lookup_key').eq('is_active', true).in('addon_key', ordinary.map(a => a.addon_name));
  for (const addon of ordinary) {
    // Add-ons priced by home size use the member's own size and are found by lookup_key, like Deep Clean.
    const sized = sizedRows?.find((r: any) => r.addon_key === addon.addon_name && Object.keys(r.size_prices ?? {}).length > 0);
    if (sized) {
      if (!cleaningSize) throw new Error('sized_addon_requires_cleaning_plan');
      const { data: quote, error: quoteError } = await admin.rpc('deep_clean_catalog_quote', { _addon_key: addon.addon_name, _size: cleaningSize, _quarterly: false });
      if (quoteError || !quote) throw new Error(quoteError?.message ?? 'addon_price_unavailable');
      const found = await stripe.prices.list({ active: true, lookup_keys: [quote.lookup_key], limit: 1 });
      if (!found.data[0] || found.data[0].unit_amount !== quote.price_cents) throw new Error('addon_price_not_configured_for_this_mode');
      lines.push({ price: found.data[0].id, quantity: addon.qty });
      continue;
    }
    const row = rows?.find((r: any) => r.addon_name === addon.addon_name);
    let price = stripeMode() === 'test' ? row?.stripe_price_id_test : row?.stripe_price_id;
    if (!price) {
      // Catalog add-ons without a saved price id (the Dec 8 additions) are found by lookup_key.
      const flat = sizedRows?.find((r: any) => r.addon_key === addon.addon_name && r.lookup_key);
      const found = flat ? await stripe.prices.list({ active: true, lookup_keys: [flat.lookup_key], limit: 1 }) : null;
      if (found?.data[0] && found.data[0].unit_amount === flat.price_cents) price = found.data[0].id;
    }
    if (!price) throw new Error('addon_price_unavailable');
    lines.push({ price, quantity: addon.qty });
  }
  return lines;
}