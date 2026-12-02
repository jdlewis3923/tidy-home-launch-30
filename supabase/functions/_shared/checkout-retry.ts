type Line = { price: string; quantity?: number };
type PendingSubscription = {
  status: string;
  metadata: Record<string, string>;
  items: { data: Array<{ price: { id: string }; quantity: number | null }> };
};
const sortedLines = (lines: Line[]) => JSON.stringify(lines.map(l => ({ price: l.price, quantity: l.quantity ?? 1 })).sort((a,b) => a.price.localeCompare(b.price)));
/** Only reuse the same unpaid member cart; never a paid subscription or changed price/extras. */
export function samePendingCheckout(sub: PendingSubscription, userId: string, items: Line[], metadata: Record<string,string>) {
  if (sub.status !== 'incomplete' || sub.metadata.user_id !== userId) return false;
  if (sortedLines(items) !== sortedLines(sub.items.data.map(l => ({ price: l.price.id, quantity: l.quantity ?? 1 })))) return false;
  return ['services_json', 'sizes_json', 'addons_json', 'car_wash_json', 'referral_code', 'zip', 'billing_period', 'preferred_day', 'preferred_time', 'access_water_spigot', 'access_electrical_outlet', 'access_washing_allowed'].every(k => (sub.metadata[k] ?? '') === (metadata[k] ?? ''));
}
export function stableCheckoutMetadata(metadata: Record<string,string>) {
  return Object.fromEntries(Object.entries(metadata).filter(([key]) => key !== 'signed_up_at' && key !== 'plan_lines_id').sort(([a],[b]) => a.localeCompare(b)));
}
export function checkoutSnapshotId(hash: string) {
  return `${hash.slice(0,8)}-${hash.slice(8,12)}-4${hash.slice(13,16)}-8${hash.slice(17,20)}-${hash.slice(20,32)}`;
}