// Tidy — MAP text-back (owner, 28 Dec 2026).
// When a MAP agent's message carries "TEXT BACK: YES", the caller asked Tidy to
// text them. This reads the caller's own question, writes a personal answer with
// the support assistant (quote engine + pre-send reply review), sends it through
// send-twilio-sms, threads it into the caller's text conversation, and logs the
// call + text for the owner. Never a template: if the assistant is not confident
// or the review blocks it, nothing is sent and the owner gets the draft instead.
import { runSupportAssistant, type SupportMsg } from './support-assistant.ts';
import { vendorFetch } from './http.ts';
import type { MapDB, MapMessage } from './map-worker.ts';

export const wantsTextBack = (raw: string) => /TEXT\s*BACK\s*[:\-]?\s*(YES|SI|SÍ)\b/i.test(raw);

function callerRequest(m: MapMessage): string {
  const p = m.parsed, es = p.language === 'es';
  const facts = [
    p.caller && `${es ? 'Nombre' : 'Name'}: ${p.caller}`,
    p.zip && `ZIP: ${p.zip}`,
    p.service && `${es ? 'Servicio' : 'Service'}: ${p.service}`,
    p.plan?.sqft && `${p.plan.sqft} sq ft`,
    p.plan?.bedrooms && `${p.plan.bedrooms} ${es ? 'cuartos' : 'bedrooms'}`,
    p.plan?.bathrooms && `${p.plan.bathrooms} ${es ? 'baños' : 'bathrooms'}`,
    p.plan?.cadence && `${es ? 'Frecuencia' : 'How often'}: ${p.plan.cadence}`,
  ].filter(Boolean).join(' · ');
  const ask = (p.message || p.reason || '').replace(/TEXT\s*BACK\s*[:\-]?\s*(YES|SI|SÍ)\b/ig, '').trim();
  return `${ask}${facts ? `\n(${facts})` : ''}`.trim();
}

export async function mapTextBack(db: MapDB, m: MapMessage, raw: string): Promise<{ sent: boolean; reason: string }> {
  if (m.is_test || !wantsTextBack(raw)) return { sent: false, reason: 'not_requested' };
  const p = m.parsed, phone = p.phone;
  if (!phone) return { sent: false, reason: 'no_phone' };
  const { data: stopped } = await db.from('contacts').select('id').eq('phone', phone).eq('sms_stopped', true).limit(1);
  if (stopped?.length) return { sent: false, reason: 'stopped' };
  const { data: done } = await db.from('sms_outbox').select('id').eq('idempotency_key', `map-textback:${m.id}`).limit(1);
  if (done?.length) return { sent: false, reason: 'already_sent' };

  const lang = p.language === 'es' ? 'es' : 'en';
  const request = callerRequest(m);
  const history: SupportMsg[] = [{ role: 'user', content: request || (lang === 'es' ? 'Quiero información de Tidy.' : 'I would like information about Tidy.') }];
  const context = `This person just CALLED Tidy (the phone answering service took the call) and asked Tidy to text them. ` +
    `The message above is what they asked on the call, written down by the answering-service agent. ` +
    `Open by thanking them for calling Tidy, answer exactly what they asked, ask only for the details still needed for an exact price. Do not add a sign-off; Tidy adds it when sending.`;
  const result = await runSupportAssistant(history, 'sms', lang, context);
  const confident = !result.escalate && result.confidence >= 0.7 && !!result.reply;

  // Thread into the caller's text conversation so their reply continues it.
  let convId: string | null = null;
  const { data: conv } = await db.from('support_conversations').select('id').eq('customer_phone_e164', phone).eq('channel', 'sms').order('created_at', { ascending: false }).limit(1).maybeSingle();
  if ((conv as { id?: string } | null)?.id) convId = (conv as { id: string }).id;
  else {
    const { data: created } = await db.from('support_conversations').insert({ channel: 'sms', customer_phone_e164: phone, status: 'open' }).select('id').single();
    convId = (created as { id?: string } | null)?.id ?? null;
  }
  if (convId) await db.from('support_messages').insert({ conversation_id: convId, direction: 'inbound', sender_type: 'customer', body: `[Phone call via MAP] ${request}`.slice(0, 4000) });

  let sent = false, status = 'held_for_owner';
  if (confident) {
    const res = await vendorFetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-twilio-sms`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to_phone_e164: phone, body: result.reply, idempotency_key: `map-textback:${m.id}`, template_name: 'map-textback', triggered_by: 'map-textback', message_purpose: 'customer_transactional' }),
    });
    const out = await res.json().catch(() => ({}));
    sent = res.ok && (out?.sent === true || out?.queued === true);
    status = out?.queued ? 'queued_for_window' : sent ? 'sent' : `send_failed:${String(out?.error ?? res.status).slice(0, 80)}`;
    if (sent && convId) await db.from('support_messages').insert({ conversation_id: convId, direction: 'outbound', sender_type: 'assistant', body: result.reply });
  }

  // One log for the owner: the call and the text (or the held draft).
  const title = `MAP text-back ${sent ? 'sent' : 'held'}: ${p.caller || phone}`.slice(0, 200);
  const body = `Caller asked (via MAP): ${request}\n\n${sent ? 'Tidy texted:' : 'NOT SENT (needs you). Draft:'} ${result.reply || '(no draft)'}\n\nStatus: ${status}`;
  await db.from('admin_alerts').upsert({
    alert_type: 'map_call', level: sent ? 'info' : 'action', category: 'operations', tier: sent ? 'digest' : 'urgent', night_ok: false,
    title, body: body.slice(0, 5000), context: { map_message_id: m.id, phone, status },
    action_label: 'Open MAP call', action_url: `/admin/map-inbox?message=${m.id}`, dedupe_key: `map:${m.id}:textback`,
  }, { onConflict: 'dedupe_key', ignoreDuplicates: true });
  await db.from('integration_logs').insert({ source: 'internal', event: 'map-textback', status: sent ? 'success' : 'warning', error_message: sent ? null : status, detail: { map_message_id: m.id, status } }).then(() => {}, () => {});
  return { sent, reason: status };
}
