export type DeliveryHealthRow = {
  id: string; channel: string; status: string; triggered_at: string;
  delivered_at: string | null; brevo_message_id: string | null; twilio_sid: string | null;
};

/** Provider acceptance is not delivery. Repeated rows for a receipt count once. */
export function deliveryHealth(rows: DeliveryHealthRow[]) {
  const latest = new Map<string, DeliveryHealthRow>();
  for (const row of rows) {
    const providerId = row.channel === 'sms' ? row.twilio_sid : row.brevo_message_id;
    const key = `${row.channel}:${providerId?.trim().replace(/^<|>$/g, '') || row.id}`;
    const previous = latest.get(key);
    if (!previous || Date.parse(row.triggered_at) > Date.parse(previous.triggered_at) ||
      (Date.parse(row.triggered_at) === Date.parse(previous.triggered_at) && row.delivered_at && !previous.delivered_at)) latest.set(key, row);
  }
  const messages = [...latest.values()];
  const delivered = messages.filter(row => row.status === 'delivered' || (row.status === 'sent' && !!row.delivered_at)).length;
  const accepted = messages.filter(row => row.status === 'sent' || row.status === 'delivered').length;
  const bounced = messages.filter(row => row.status === 'bounced').length;
  const failed = messages.filter(row => row.status === 'failed').length;
  const pendingReceipts = messages.filter(row => row.status === 'sent' && !row.delivered_at).length;
  const total = messages.length;
  return { total, accepted, delivered, bounced, failed, pendingReceipts,
    deliveryRate: total ? Math.round(delivered / total * 1000) / 10 : null,
    bounceRate: total ? Math.round(bounced / total * 1000) / 10 : null,
  };
}