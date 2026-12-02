import { jsonResponse } from './cors.ts';

/** An in-app owner alert only; no competing email or SMS sender. */
export async function checkoutFailure(admin: any, userId: string, reservationId: string | undefined, error: string, status: number, details: Record<string, unknown> = {}) {
  console.error('[checkout] rejected', { error, status, reservation_id: reservationId });
  const key = `checkout:${reservationId ?? userId}:${error}`;
  try {
    const { data } = await admin.from('admin_alerts').select('id').eq('dedupe_key', key).is('resolved_at', null).limit(1);
    if (!data?.length) {
      const { error: alertError } = await admin.from('admin_alerts').insert({
        alert_type: 'checkout_failed', title: 'Customer checkout needs attention',
        body: `Checkout stopped: ${error}. No payment was confirmed by this request.`,
        context: { user_id: userId, reservation_id: reservationId, error, status },
        dedupe_key: key, level: 'warning', tier: 'digest',
        action_label: error === 'lawn_unverified' ? 'Verify lawn' : 'Review reservation',
        action_url: error === 'lawn_unverified' ? '/admin/lawn-verification' : '/admin/reservations',
      });
      if (alertError) console.error('[checkout] alert failed', alertError.message);
    }
  } catch (e) { console.error('[checkout] alert failed', e instanceof Error ? e.message : 'unknown'); }
  return jsonResponse({ ok: false, error, ...details }, status);
}