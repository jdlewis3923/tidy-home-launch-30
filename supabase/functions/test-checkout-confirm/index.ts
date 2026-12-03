import '../_shared/http.ts'; // bounds every outbound call in this invocation (timeouts)
// Tidy — test-checkout-confirm.
//
// Automated checkout acceptance without the hosted-page captcha: for an
// isolated test account ONLY (agent-test+<id>@example.com), confirm that
// account's own pending first invoice server-side with Stripe's test card
// pm_card_visa. The normal webhook then activates the plan exactly as a real
// browser payment would. Any other account gets 403, and only the TEST secret
// key is ever used, so a live member can never reach this path.

import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { isIsolatedTestAccount } from '../_shared/stripe-mode.ts';

const Input = z.object({ subscription_id: z.string().regex(/^sub_[A-Za-z0-9]+$/), card: z.enum(['visa', 'declined']).optional() });

Deno.serve(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
  const auth = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: u, error: uErr } = await auth.auth.getUser();
  if (uErr || !u.user) return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
  if (!isIsolatedTestAccount(u.user.email)) return jsonResponse({ ok: false, error: 'test_accounts_only' }, 403);

  const key = Deno.env.get('STRIPE_TEST_SECRET_KEY');
  if (!key || !/^(sk|rk)_test_/.test(key)) return jsonResponse({ ok: false, error: 'stripe_test_key_missing' }, 500);

  let body: unknown;
  try { body = await req.json(); } catch { return jsonResponse({ ok: false, error: 'invalid JSON body' }, 400); }
  const parsed = Input.safeParse(body);
  if (!parsed.success) return jsonResponse({ ok: false, error: 'validation_failed', details: parsed.error.flatten() }, 400);

  const stripe = new Stripe(key, { apiVersion: '2024-12-18.acacia', httpClient: Stripe.createFetchHttpClient() });
  try {
    const sub = await stripe.subscriptions.retrieve(parsed.data.subscription_id, { expand: ['latest_invoice.payment_intent'] });
    if (sub.metadata?.user_id !== u.user.id) return jsonResponse({ ok: false, error: 'not_your_subscription' }, 403);
    // deno-lint-ignore no-explicit-any
    const invoice = sub.latest_invoice as any;
    // deno-lint-ignore no-explicit-any
    let pi = invoice?.payment_intent as any;
    if (!pi || typeof pi === 'string') return jsonResponse({ ok: false, error: 'no_payment_intent', status: sub.status }, 409);
    if (pi.status !== 'succeeded') {
      try { pi = await stripe.paymentIntents.confirm(pi.id, { payment_method: parsed.data.card === 'declined' ? 'pm_card_chargeDeclined' : 'pm_card_visa' }); }
      catch (e) { if (parsed.data.card !== 'declined') throw e; const after = await stripe.subscriptions.retrieve(sub.id); return jsonResponse({ ok: true, mode: 'test', declined: true, decline: e instanceof Error ? e.message : 'declined', subscription_status: after.status }); }
    }
    const after = await stripe.subscriptions.retrieve(sub.id);
    return jsonResponse({ ok: pi.status === 'succeeded', mode: 'test', payment_intent_status: pi.status, subscription_status: after.status, amount_cents: pi.amount });
  } catch (err) {
    return jsonResponse({ ok: false, error: err instanceof Error ? err.message : 'unknown error' }, 500);
  }
});
