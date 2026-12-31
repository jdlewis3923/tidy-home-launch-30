import '../_shared/http.ts'; // bounds every outbound call in this invocation (timeouts)
// Tidy — Sales Assist (owner, 29 Dec 2026). Admin-only, behind app_settings.sales_assist.enabled.
// Actions:
//   status                      -> { enabled, live_transcription }
//   ask {question, lead_id?, history?}            -> grounded ES/EN answer card (owner reads it aloud)
//   start {call_sid, consent:true}                -> starts Twilio real-time transcription (no recording)
//   stop {call_sid}                                -> stops it
//   events {call_sid, after_seq?}                 -> final transcript lines since a sequence number
//   summary {lead_id?, turns}                     -> post-call summary saved on the lead (details.sales_assist)
// The AI never speaks to the customer. Live audio processing starts only after the owner
// confirms the customer agreed. Twilio transcribes; nothing is recorded.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { salesAssistAnswer, salesAssistSummary } from '../_shared/sales-assist.ts';
import { isProLead, salesAssistProAnswer } from '../_shared/sales-assist-pro.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const Turn = z.object({ who: z.enum(['customer', 'owner']), text: z.string().max(2000) });
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('status') }),
  z.object({ action: z.literal('ask'), question: z.string().trim().min(1).max(2000), lead_id: z.string().uuid().optional(), history: z.array(Turn).max(40).default([]) }),
  z.object({ action: z.literal('start'), call_sid: z.string().regex(/^CA[0-9a-f]{32}$/), consent: z.literal(true) }),
  z.object({ action: z.literal('stop'), call_sid: z.string().regex(/^CA[0-9a-f]{32}$/) }),
  z.object({ action: z.literal('events'), call_sid: z.string().regex(/^CA[0-9a-f]{32}$/), after_id: z.number().int().default(0) }),
  z.object({ action: z.literal('summary'), lead_id: z.string().uuid().optional(), call_sid: z.string().optional(), turns: z.array(Turn).min(1).max(200) }),
]);

async function settings(): Promise<{ enabled: boolean; live_transcription: boolean; model?: string; reasoning?: string }> {
  const { data } = await db.from('app_settings').select('value').eq('key', 'sales_assist').maybeSingle();
  const v = ((data as { value?: unknown } | null)?.value ?? {}) as { enabled?: boolean; live_transcription?: boolean; model?: string; reasoning?: string };
  return { enabled: v.enabled === true, live_transcription: v.live_transcription === true, model: typeof v.model === 'string' ? v.model : undefined, reasoning: typeof v.reasoning === 'string' ? v.reasoning : undefined };
}

async function lead(id?: string) {
  if (!id) return null;
  const { data } = await db.from('leads').select('id, first_name, last_name, zip, lang, phone, source, details').eq('id', id).maybeSingle();
  return (data as Record<string, unknown> | null) ?? null;
}

function twilio(path: string, params: Record<string, string>) {
  const sid = Deno.env.get('TWILIO_ACCOUNT_SID'), token = Deno.env.get('TWILIO_AUTH_TOKEN');
  if (!sid || !token) throw new Error('twilio_not_configured');
  return fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}${path}`, {
    method: 'POST', headers: { Authorization: `Basic ${btoa(`${sid}:${token}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params), signal: AbortSignal.timeout(15000),
  });
}

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const auth = await requireServiceOrAdmin(req); if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ error: parsed.error.flatten() }, 400);
  const b = parsed.data;
  const s = await settings();
  if (b.action === 'status') return jsonResponse({ ok: true, enabled: s.enabled, live_transcription: s.live_transcription });
  if (!s.enabled) return jsonResponse({ error: 'Sales Assist is off (app_settings.sales_assist.enabled)' }, 403);
  const key = Deno.env.get('LOVABLE_API_KEY');

  try {
    if (b.action === 'ask') {
      if (!key) return jsonResponse({ error: 'AI is not configured' }, 500);
      const l = await lead(b.lead_id);
      const pro = isProLead(l);
      const answer = await (pro ? salesAssistProAnswer : salesAssistAnswer)(db, key, b.question, l, b.history, { model: s.model, reasoning: s.reasoning });
      await db.from('integration_logs').insert({ source: 'internal', event: 'sales-assist', status: 'success', error_message: null, detail: { action: 'ask', mode: pro ? 'pro' : 'customer', lead_id: b.lead_id ?? null, ms: answer.timing_ms, needs_owner: answer.needs_owner } }).then(() => {}, () => {});
      return jsonResponse({ ok: true, answer });
    }
    if (b.action === 'start') {
      if (!s.live_transcription) return jsonResponse({ error: 'Live transcription is off (app_settings.sales_assist.live_transcription). Use the manual question box.' }, 403);
      const cb = `${Deno.env.get('SUPABASE_URL')}/functions/v1/sales-assist-transcript`;
      const r = await twilio(`/Calls/${b.call_sid}/Transcriptions.json`, {
        Name: `sales-assist-${b.call_sid}`, Track: 'both_tracks', LanguageCode: 'es-US', TranscriptionEngine: 'google', SpeechModel: 'telephony',
        PartialResults: 'false', EnableAutomaticPunctuation: 'true', StatusCallbackUrl: cb, StatusCallbackMethod: 'POST',
      });
      const text = await r.text();
      await db.from('integration_logs').insert({ source: 'internal', event: 'sales-assist', status: r.ok ? 'success' : 'error', error_message: r.ok ? null : text.slice(0, 300), detail: { action: 'start', call_sid: b.call_sid, by: auth.userId } }).then(() => {}, () => {});
      if (!r.ok) return jsonResponse({ error: 'Live transcription could not start', status: r.status, details: text.slice(0, 400) }, 502);
      return jsonResponse({ ok: true, transcription_sid: (() => { try { return JSON.parse(text).sid; } catch { return null; } })() });
    }
    if (b.action === 'stop') {
      const r = await twilio(`/Calls/${b.call_sid}/Transcriptions/sales-assist-${b.call_sid}.json`, { Status: 'stopped' });
      return jsonResponse({ ok: r.ok || r.status === 404, status: r.status });
    }
    if (b.action === 'events') {
      const { data } = await db.from('sales_assist_events').select('id, track, text, created_at').eq('call_sid', b.call_sid).gt('id', b.after_id).order('id').limit(50);
      return jsonResponse({ ok: true, events: data ?? [] });
    }
    if (b.action === 'summary') {
      if (!key) return jsonResponse({ error: 'AI is not configured' }, 500);
      const l = await lead(b.lead_id);
      const sum = await salesAssistSummary(key, l, b.turns);
      if (l) {
        const d = (l.details ?? {}) as Record<string, unknown>;
        const prior = Array.isArray(d.sales_assist) ? d.sales_assist as unknown[] : [];
        await db.from('leads').update({ details: { ...d, sales_assist: [...prior, { at: new Date().toISOString(), call_sid: b.call_sid ?? null, ...sum }].slice(-10) } }).eq('id', l.id as string);
      }
      return jsonResponse({ ok: true, ...sum });
    }
  } catch (e) {
    console.error('[sales-assist]', e);
    return jsonResponse({ error: (e as Error).message ?? 'failed' }, 500);
  }
  return jsonResponse({ error: 'unknown action' }, 400);
});
