// Admin-only: reports which Stripe account and mode each configured key belongs to. Never returns key material.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { stripeMode, stripeModeConflict } from '../_shared/stripe-mode.ts';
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
