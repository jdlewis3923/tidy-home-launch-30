// Admin only: one-tap call back. Twilio rings the owner first, then bridges to the customer
// showing the Tidy number as caller ID. Every request is logged in callback_calls. dry_run places no call.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { toE164 } from '../_shared/member-followups.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const OWNER = Deno.env.get('CALLBACK_OWNER_NUMBER') ?? '+13052404465';
const TIDY = Deno.env.get('CALLBACK_CALLER_ID') ?? '+17868291141';
const Body = z.object({
  phone: z.string().trim().min(7).max(30), name: z.string().trim().max(80).optional(),
  target_kind: z.enum(['lead', 'partial_lead', 'map_message', 'reservation', 'assisted_reservation', 'quote', 'other']), target_id: z.string().max(80).optional(),
  dry_run: z.boolean().default(false),
});

export function bridgeTwiml(customer: string, callerId: string) {
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Dial callerId="${callerId}" answerOnBridge="true" timeout="30"><Number>${customer}</Number></Dial></Response>`;
}

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const auth = await requireServiceOrAdmin(req); if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ error: parsed.error.flatten().fieldErrors }, 400);
  const b = parsed.data;
  const customer = toE164(b.phone);
  if (!customer || !/^\+1\d{10}$/.test(customer)) return jsonResponse({ error: 'A US phone number is required' }, 400);
  if (customer === OWNER || customer === TIDY) return jsonResponse({ error: 'That is a Tidy number' }, 400);
  const log = async (status: string, call_sid: string | null, error: string | null) => {
    const { data } = await admin.from('callback_calls').insert({ created_by: auth.userId, target_kind: b.target_kind, target_id: b.target_id ?? null, customer_name: b.name ?? null, customer_phone: customer, call_sid, status, error, is_test: b.dry_run }).select('id').single();
    return data?.id ?? null;
  };
  if (b.dry_run) return jsonResponse({ ok: true, dry_run: true, id: await log('dry_run', null, null), rings: OWNER, then_dials: customer, caller_id: TIDY, twiml: bridgeTwiml(customer, TIDY) });
  const sid = Deno.env.get('TWILIO_ACCOUNT_SID'), token = Deno.env.get('TWILIO_AUTH_TOKEN');
  if (!sid || !token) return jsonResponse({ error: 'Phone service is not configured', id: await log('failed', null, 'twilio_not_configured') }, 500);
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
    method: 'POST', headers: { Authorization: `Basic ${btoa(`${sid}:${token}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: OWNER, From: TIDY, Twiml: bridgeTwiml(customer, TIDY) }), signal: AbortSignal.timeout(15000),
  });
  const text = await r.text();
  if (!r.ok) {
    console.error(`[call-back] Twilio ${r.status}: ${text}`);
    return jsonResponse({ error: 'The call could not be started', status: r.status, details: text.slice(0, 400), id: await log('failed', null, text.slice(0, 400)) }, 502);
  }
  const callSid = (() => { try { return JSON.parse(text).sid as string; } catch { return null; } })();
  return jsonResponse({ ok: true, id: await log('started', callSid, null), call_sid: callSid });
});
