import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { enforceRateLimit } from '../_shared/rate-limit.ts';
const schema = z.object({ event: z.enum(['RES_STARTED', 'CUSTOM_QUOTE', 'PRICE_SEEN']), email: z.string().trim().toLowerCase().email().max(254), phone: z.string().trim().min(10).max(32).optional(), first_name: z.string().trim().max(80).optional(), zip: z.string().regex(/^\d{5}$/).optional(), lang: z.enum(['en', 'es']).default('en'), sms_service: z.boolean().default(false), internal: z.boolean().optional() });
Deno.serve(async req => {
 const headers = { ...corsHeaders, 'Content-Type': 'application/json' };
 if (req.method === 'OPTIONS') return new Response('ok', { headers });
 if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'method_not_allowed' }), { status: 405, headers });
 const limited = await enforceRateLimit(req, { bucket: 'lifecycle-capture', limit: 20, windowSeconds: 300 });
 if (limited) return limited;
 const parsed = schema.safeParse(await req.json().catch(() => null));
 if (!parsed.success) return new Response(JSON.stringify({ error: parsed.error.flatten() }), { status: 400, headers });
 if (parsed.data.internal) return new Response(JSON.stringify({ ok: true, ignored: 'internal' }), { status: 200, headers }); // owner devices are never counted
 const url = Deno.env.get('SUPABASE_URL'); const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if (!url || !key) return new Response(JSON.stringify({ error: 'not_configured' }), { status: 503, headers });
 const admin = createClient(url, key); const b = parsed.data;
 const { data: cid, error } = await admin.rpc('lifecycle_capture_contact', { _email: b.email, _phone: b.phone ?? null, _first: b.first_name ?? null, _last: null, _zip: b.zip ?? null, _lang: b.lang, _sms: b.sms_service });
 if (error || !cid) return new Response(JSON.stringify({ error: 'capture_failed' }), { status: 500, headers });
 const { error: dispatchError } = await admin.rpc('lifecycle_dispatch', { _contact_id: cid, _event: b.event, _key: `capture:${cid}:${b.event}` });
 return new Response(JSON.stringify({ ok: !dispatchError }), { status: dispatchError ? 500 : 200, headers });
});
