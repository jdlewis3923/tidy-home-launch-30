// Tidy — price-text-send: fast path for "Text me my price" on /founding.
// Public (anon) caller passes only its session id. It can only release the
// server-built, already-queued price text for that session, and only inside
// the 8 AM–9 PM ET window (release_after). Test leads are dry_run rows and
// are never found here. The 15-minute sms-outbox-release cron is the backstop.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://esm.sh/zod@3.23.8';
import { handleCors, jsonResponse } from '../_shared/cors.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const Body = z.object({ session: z.string().min(8).max(64) });

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonResponse({ ok: false, error: parsed.error.flatten().fieldErrors }, 400);
  const admin = createClient(URL_, KEY, { auth: { persistSession: false } });
  const { data: lead } = await admin.from('founding_partial_leads').select('id,is_test').eq('session_id', parsed.data.session).maybeSingle();
  if (!lead || lead.is_test) return jsonResponse({ ok: true, sent: false });
  const { data: row } = await admin.from('sms_outbox').select('*').eq('idempotency_key', `price-text:${lead.id}`)
    .eq('status', 'queued').lte('release_after', new Date().toISOString()).maybeSingle();
  if (!row) return jsonResponse({ ok: true, sent: false, reason: 'queued_or_done' });
  const res = await fetch(`${URL_}/functions/v1/send-twilio-sms`, {
    method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ to_phone_e164: row.to_phone_e164, body: row.body, idempotency_key: row.idempotency_key,
      template_name: row.template_name, triggered_by: 'price-text-send', skip_window: true, message_purpose: 'other' }),
  });
  const p = await res.json().catch(() => ({}));
  if (res.ok && p.ok === true && (p.message_sid || p.reason === 'duplicate_idempotency_key')) {
    await admin.from('sms_outbox').update({ status: 'sent', attempts: (row.attempts ?? 0) + 1, twilio_sid: p.message_sid ?? null, sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', row.id).eq('status', 'queued');
    return jsonResponse({ ok: true, sent: true });
  }
  // Leave it queued; the outbox cron retries and raises the standard failure alert.
  return jsonResponse({ ok: true, sent: false, reason: 'deferred_to_outbox' });
});
