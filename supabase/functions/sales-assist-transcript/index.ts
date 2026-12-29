import '../_shared/http.ts'; // bounds every outbound call in this invocation (timeouts)
// Tidy — Sales Assist transcript webhook. Twilio Real-Time Transcription posts here
// (form-encoded, X-Twilio-Signature verified against TWILIO_AUTH_TOKEN before anything is stored).
// Only FINAL lines are kept, as text, in public.sales_assist_events; no audio is ever stored.
// Track on the owner's call: outbound_track = the customer's voice, inbound_track = the owner's.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const TOKEN = Deno.env.get('TWILIO_AUTH_TOKEN');
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

async function sign(url: string, params: Record<string, string>, token: string) {
  let data = url;
  for (const k of Object.keys(params).sort()) data += k + params[k];
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(token), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)))));
}
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  if (!TOKEN) return new Response('not configured', { status: 500 });
  const sig = req.headers.get('X-Twilio-Signature');
  if (!sig) return new Response('missing signature', { status: 403 });
  const form = await req.formData().catch(() => null);
  if (!form) return new Response('bad body', { status: 400 });
  const p: Record<string, string> = {};
  for (const [k, v] of form.entries()) p[k] = typeof v === 'string' ? v : '';
  const u = new URL(req.url), proto = req.headers.get('x-forwarded-proto') ?? 'https', host = req.headers.get('x-forwarded-host') ?? u.host;
  const urls = [`${Deno.env.get('SUPABASE_URL')}/functions/v1/sales-assist-transcript`, `${proto}://${host}${u.pathname}${u.search}`, `${proto}://${host}/functions/v1/sales-assist-transcript`, req.url];
  let ok = false;
  for (const url of urls) if (same(await sign(url, p, TOKEN), sig)) { ok = true; break; }
  if (!ok) return new Response('bad signature', { status: 403 });

  const event = p.TranscriptionEvent ?? '';
  if (event === 'transcription-content' && (p.Final ?? 'true') === 'true') {
    let text = '';
    try { text = String(JSON.parse(p.TranscriptionData ?? '{}').transcript ?? '').trim(); } catch { /* ignore */ }
    if (text && p.CallSid) {
      await db.from('sales_assist_events').insert({ call_sid: p.CallSid, track: p.Track === 'inbound_track' ? 'owner' : 'customer', text: text.slice(0, 2000), sequence_id: Number(p.SequenceId ?? 0) || null });
    }
  } else if (event === 'transcription-error') {
    await db.from('integration_logs').insert({ source: 'internal', event: 'sales-assist-transcript', status: 'error', error_message: (p.TranscriptionError ?? 'transcription error').slice(0, 300), detail: { call_sid: p.CallSid ?? null, code: p.TranscriptionErrorCode ?? null } }).then(() => {}, () => {});
  }
  return new Response(null, { status: 204 });
});
