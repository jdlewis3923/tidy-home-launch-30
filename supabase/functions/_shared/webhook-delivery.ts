export interface WebhookLog {
  source: string;
  event: string;
  status: string;
  detail?: Record<string, unknown> | null;
}

/** API calls share integration_logs with callbacks; provider name is not delivery evidence. */
export function webhookDeliveryStats(logs: WebhookLog[]) {
  const deliveries = logs.filter(row => {
    if (!['success', 'error'].includes(row.status)) return false;
    if (row.detail?.is_test === true || row.detail?.test === true || row.detail?.livemode === false) return false;
    if (row.source === 'stripe') return /^evt_[A-Za-z0-9]+$/.test(row.event);
    return /webhook/i.test(row.event);
  });
  const total = deliveries.length;
  const ok = deliveries.filter(row => row.status === 'success').length;
  return { total, ok, excluded: logs.length - total, value: total ? Math.round(ok / total * 1000) / 10 : null };
}