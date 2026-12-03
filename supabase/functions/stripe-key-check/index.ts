// Admin-only: reports which Stripe account and mode each configured key belongs to. Never returns key material.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { stripeMode, stripeModeConflict } from '../_shared/stripe-mode.ts';
import { safeWebhookProbe } from '../_shared/stripe-webhook-probe.ts';
const reply = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
async function describe(name: string) {
  const key = Deno.env.get(name);
  if (!key) return { name, set: false };
  const mode = key.startsWith('sk_live_') ? 'live' : key.startsWith('sk_test_') ? 'test' : key.startsWith('rk_') ? 'restricted' : 'unknown';
  try {
    const r = await fetch('https://api.stripe.com/v1/account', { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
    const j = await r.json();
    return { name, set: true, mode, http: r.status, account: j.id ?? null, error: j.error?.message ?? null };
  } catch (e) { return { name, set: true, mode, error: String(e) }; }
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const auth = await requireServiceOrAdmin(req); if (!auth.ok) return reply({ error: auth.error }, auth.status);
  const body = await req.json().catch(() => ({}));
  if (body?.action === 'webhook_diagnostics' || body?.action === 'retry_webhook_probe') {
    const key = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
    if (!/^(sk|rk)_live_/.test(key)) return reply({ ok: false, error: 'live_key_required' }, 409);
    const stripeRequest = async (path: string, method = 'GET', form?: URLSearchParams) => {
      const response = await fetch(`https://api.stripe.com/v1/${path}`, {
        method, headers: { Authorization: `Bearer ${key}`, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
        body: form, signal: AbortSignal.timeout(15000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(`Stripe ${response.status}: ${data.error?.message ?? 'request failed'}`);
      return data;
    };
    try {
      const endpointId = 'we_1TRJQKD7AxvAjJGv6lHepaPd';
      const endpoint = await stripeRequest(`webhook_endpoints/${endpointId}`);
      if (!endpoint.livemode || endpoint.status !== 'enabled' || !String(endpoint.url).endsWith('/functions/v1/stripe-webhook')) return reply({ ok: false, error: 'live_endpoint_not_enabled' }, 409);
      if (body.action === 'retry_webhook_probe') {
        if (!/^evt_[A-Za-z0-9]+$/.test(String(body.event_id ?? ''))) return reply({ ok: false, error: 'invalid_event_id' }, 400);
        const event = await stripeRequest(`events/${body.event_id}`);
        // Only an unconfirmed payment-intent proof event. Never retry a paid,
        // customer/subscription/invoice event from this diagnostic action.
        if (!safeWebhookProbe(event)) return reply({ ok: false, error: 'safe_unconfirmed_probe_required' }, 409);
        await stripeRequest(`events/${event.id}/retry`, 'POST', new URLSearchParams({ webhook_endpoint: endpointId }));
        return reply({ ok: true, resend_requested: true, event_id: event.id, event_type: event.type, mode: 'live', charged: false });
      }
      const events = await stripeRequest('events?type=payment_intent.created&limit=50');
      return reply({ ok: true, mode: 'live', live_signing_secret_set: !!Deno.env.get('STRIPE_LIVE_WEBHOOK_SECRET'),
        endpoint: { id: endpoint.id, enabled: endpoint.status === 'enabled', live: endpoint.livemode, correct_path: true, enabled_events: endpoint.enabled_events },
        safe_probe_events: (events.data ?? []).filter((e: { data?: { object?: { status?: string; metadata?: { purpose?: string } } } }) => e.data?.object?.metadata?.purpose === 'live_key_proof' && e.data.object.status === 'requires_payment_method').map((e: { id: string; created: number }) => ({ id: e.id, created: e.created })),
      });
    } catch (error) { return reply({ ok: false, error: error instanceof Error ? error.message : 'Stripe diagnostic failed' }, 502); }
  }
  if (body?.action === 'probe_live') {
    const key = Deno.env.get('STRIPE_SECRET_KEY') ?? '';
    const get = async (path: string) => { const r = await fetch(`https://api.stripe.com/v1/${path}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) }); const j = await r.json(); return { path, http: r.status, error: j.error?.message?.slice(0, 160) ?? null }; };
    const reads = await Promise.all(['customers?limit=1', 'subscriptions?limit=1', 'prices?limit=1', 'payment_intents?limit=1', 'invoices?limit=1', 'setup_intents?limit=1'].map(get));
    let intent = null;
    if (body.create_intent && typeof body.reservation_id === 'string') {
      const f = new URLSearchParams({ amount: '4500', currency: 'usd', 'automatic_payment_methods[enabled]': 'true', description: 'Tidy live-account proof (not confirmed, no charge)', 'metadata[reservation_id]': body.reservation_id, 'metadata[purpose]': 'live_key_proof' });
      const r = await fetch('https://api.stripe.com/v1/payment_intents', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: f, signal: AbortSignal.timeout(8000) });
      const j = await r.json(); intent = { http: r.status, id: j.id ?? null, livemode: j.livemode ?? null, status: j.status ?? null, error: j.error?.message ?? null };
    }
    return reply({ reads, intent });
  }
  return reply({ stripe_mode: stripeMode(), conflict: stripeModeConflict(), keys: await Promise.all(['STRIPE_SECRET_KEY', 'STRIPE_TEST_SECRET_KEY'].map(describe)) });
});
