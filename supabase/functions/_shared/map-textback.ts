// Tidy — MAP text-back (owner, 28 Dec 2026).
// MAP is Tidy's inbound reception and intake. When a MAP note carries
// "TEXT BACK: YES" (caller gave permission and confirmed a mobile number),
// Tidy's own Customer Care answers the caller's exact question by text:
//   support assistant (quote engine + pre-send reply review) -> send-twilio-sms
//   -> threaded into the caller's support conversation (the Sales Desk owns it next).
// Never a template. Anything that cannot be answered safely becomes an actionable
// Customer Care exception (admin_alerts), never a silent drop: no number, landline,
// opt-out, duplicate note, missing question, an answer the assistant isn't sure of,
// a review block, or a failed send. Delivery failures after sending are raised by the
// existing twilio-status-callback / sms-status-backfill alerts.
// Switch: app_settings.map_textback_mode = {mode:'off'|'test'|'on', since} (default off).
// 'test' and is_test notes compose and log the reply but never send. Historical notes
// are never answered: only notes received after `since`, and within 6 hours.
import { runSupportAssistant, type SupportMsg } from './support-assistant.ts';
import { vendorFetch } from './http.ts';
import { signCustomerText } from './customer-text-sign.ts';
import type { MapDB, MapMessage } from './map-worker.ts';

const YES = /TEXT\s*BACK\s*[:\-]?\s*(YES|SI|SÍ)\b/i;
const NO_MOBILE = /\b(LANDLINE|NOT\s+A\s+MOBILE|NO\s+MOBILE|FIJO|NO\s+TEXTS?|CAN'?T\s+TEXT)\b/i;
const NO_MOBILE_NOTE = /TEXT\s*BACK\s*[:\-]?\s*NO\s*MOBILE/i;
export const wantsTextBack = (raw: string) => YES.test(raw) || NO_MOBILE_NOTE.test(raw);

type Mode = 'off' | 'test' | 'on';
export async function textBackMode(db: MapDB): Promise<{ mode: Mode; since: string | null }> {
  const { data } = await db.from('app_settings').select('value').eq('key', 'map_textback_mode').maybeSingle();
  const v = (data as { value?: unknown } | null)?.value as { mode?: string; since?: string } | string | null | undefined;
  const raw = typeof v === 'string' ? v : v?.mode;
  const mode: Mode = raw === 'on' || raw === 'test' ? raw : 'off';
  return { mode, since: v && typeof v === 'object' ? v.since ?? null : null };
}

export function callerRequest(m: Pick<MapMessage, 'parsed'>): string {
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
  if (!ask) return '';
  return `${ask}${facts ? `\n(${facts})` : ''}`.trim();
}

/** Twilio Lookup line type ('mobile', 'landline', 'fixedVoip', ...); null when unknown. */
async function lineType(phone: string): Promise<string | null> {
  const sid = Deno.env.get('TWILIO_ACCOUNT_SID'), token = Deno.env.get('TWILIO_AUTH_TOKEN');
  if (!sid || !token) return null;
  try {
    const r = await vendorFetch(`https://lookups.twilio.com/v2/PhoneNumbers/${encodeURIComponent(phone)}?Fields=line_type_intelligence`, {
      headers: { Authorization: `Basic ${btoa(`${sid}:${token}`)}` },
    });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null) as { line_type_intelligence?: { type?: string } } | null;
    return j?.line_type_intelligence?.type ?? null;
  } catch { return null; }
}

async function exception(db: MapDB, m: MapMessage, reason: string, detail: string, draft = ''): Promise<{ sent: false; reason: string; draft?: string }> {
  const p = m.parsed;
  await db.from('admin_alerts').upsert({
    alert_type: 'map_call', level: 'action', category: 'operations', tier: m.is_test || (p.language === 'es' && ['no_mobile', 'not_mobile', 'landline', 'opted_out'].includes(reason)) ? 'digest' : 'urgent', night_ok: false, // Spanish callers get the owner's callback alert instead
    title: `${m.is_test ? '[TEST] ' : ''}Customer Care: MAP text-back not sent (${reason}) — ${p.caller || p.phone || 'caller'}`.slice(0, 200),
    body: `${detail}\n\nCaller asked (via MAP): ${callerRequest(m) || '(not recorded)'}${draft ? `\n\nDraft (not sent): ${draft}` : ''}`.slice(0, 5000),
    context: { map_message_id: m.id, phone: p.phone, reason },
    action_label: 'Open MAP call', action_url: `/admin/map-inbox?message=${m.id}`, dedupe_key: `map:${m.id}:textback`,
  }, { onConflict: 'dedupe_key', ignoreDuplicates: true });
  await db.from('integration_logs').insert({ source: 'internal', event: 'map-textback', status: 'warning', error_message: reason, detail: { map_message_id: m.id, test: m.is_test, draft: draft || null } }).then(() => {}, () => {});
  return { sent: false, reason, draft: draft || undefined };
}

/** A write the caller must hear about: a rejected row is logged, never swallowed. */
async function saved(db: MapDB, m: MapMessage, what: string, error: { message?: string } | null) {
  if (!error) return;
  console.error(`[map-textback] ${what} not saved`, error.message);
  await db.from('integration_logs').insert({ source: 'internal', event: 'map-textback', status: 'warning', error_message: `${what} not saved: ${error.message ?? 'unknown'}`.slice(0, 500), detail: { map_message_id: m.id, test: m.is_test } }).then(() => {}, () => {});
}

/** The phone's one SMS conversation: the same lookup twilio-inbound-sms uses for the customer's replies. */
export async function openTextBackConversation(db: MapDB, m: MapMessage, phone: string, request: string): Promise<string | null> {
  const { data: conv } = await db.from('support_conversations').select('id').eq('customer_phone_e164', phone).eq('channel', 'sms').order('created_at', { ascending: false }).limit(1).maybeSingle();
  let convId = (conv as { id?: string } | null)?.id ?? null;
  if (!convId) {
    const { data: created, error } = await db.from('support_conversations').insert({ channel: 'sms', customer_phone_e164: phone, status: 'open', ...(m.is_test ? { customer_name: 'TEST QA' } : {}) }).select('id').single();
    await saved(db, m, 'conversation', error);
    convId = (created as { id?: string } | null)?.id ?? null;
  }
  if (convId) {
    const { error } = await db.from('support_messages').insert({ conversation_id: convId, direction: 'inbound', sender_type: 'customer', body: `[Phone call via MAP] ${request}`.slice(0, 4000) });
    await saved(db, m, 'caller question', error);
  }
  return convId;
}

/** After the text: the outbound message in that conversation, and the owner's digest note. Test notes are closed on arrival. */
export async function recordTextBack(db: MapDB, m: MapMessage, t: { convId: string | null; phone: string; request: string; reply: string; status: string; sid?: string | null; confidence?: number }) {
  if (t.convId) {
    const prefix = m.is_test ? '[TEST, not sent] ' : t.status === 'queued_for_texting_window' ? '[queued for next send window] ' : '';
    const { error } = await db.from('support_messages').insert({ conversation_id: t.convId, direction: 'outbound', sender_type: 'ai', body: `${prefix}${signCustomerText(t.reply)}`, twilio_sid: t.sid ?? null, ai_confidence: t.confidence ?? null });
    await saved(db, m, 'text-back message', error);
  }
  const { error } = await db.from('admin_alerts').upsert({
    alert_type: 'map_call', level: 'action', category: 'operations', tier: 'digest', night_ok: false,
    title: `${m.is_test ? '[TEST] ' : ''}MAP text-back ${t.status === 'queued_for_texting_window' ? 'queued' : 'sent'}: ${m.parsed.caller || t.phone}`.slice(0, 200),
    body: `Caller asked (via MAP): ${t.request}\n\nTidy texted: ${t.reply}\n\nStatus: ${t.status}. Delivery is tracked; a failed delivery raises its own alert.`.slice(0, 5000),
    context: { map_message_id: m.id, phone: t.phone, status: t.status, conversation_id: t.convId, ...(m.is_test ? { is_test: true } : {}) },
    ...(m.is_test ? { resolved_at: new Date().toISOString() } : {}),
    action_label: 'Open MAP call', action_url: `/admin/map-inbox?message=${m.id}`, dedupe_key: `map:${m.id}:textback`,
  }, { onConflict: 'dedupe_key', ignoreDuplicates: true });
  await saved(db, m, 'digest note', error);
}

export async function mapTextBack(db: MapDB, m: MapMessage, raw: string): Promise<{ sent: boolean; reason: string; draft?: string }> {
  if (!wantsTextBack(raw)) return { sent: false, reason: 'not_requested' };
  const { mode, since } = await textBackMode(db);
  const preview = m.is_test || mode === 'test';
  if (mode === 'off' && !m.is_test) return { sent: false, reason: 'mode_off' };
  const received = new Date(m.received_at).getTime();
  if (!m.is_test && ((since && received < new Date(since).getTime()) || Date.now() - received > 6 * 3600_000)) return { sent: false, reason: 'historical' };

  const p = m.parsed, phone = p.phone;
  if (NO_MOBILE_NOTE.test(raw) && !YES.test(raw)) return exception(db, m, 'no_mobile', 'The caller has no mobile number for texts. Call them back at the number in the note.');
  if (!phone) return exception(db, m, 'no_phone', 'The MAP note has no callback number. Call MAP or check the portal for the number.');
  if (NO_MOBILE.test(raw)) return exception(db, m, 'not_mobile', 'MAP noted this number cannot receive texts. Call the customer instead.');
  const { data: stopped } = await db.from('contacts').select('id').eq('phone', phone).eq('sms_stopped', true).limit(1);
  if (stopped?.length) return exception(db, m, 'opted_out', 'This number replied STOP to Tidy texts. Do not text; call instead.');
  const { data: done } = await db.from('sms_outbox').select('id').eq('idempotency_key', `map-textback:${m.id}`).limit(1);
  if (done?.length) return { sent: false, reason: 'already_sent' };
  const { data: recent } = await db.from('sms_outbox').select('id').eq('to_phone_e164', phone).eq('template_name', 'map-textback')
    .gte('created_at', new Date(Date.now() - 6 * 3600_000).toISOString()).limit(1);
  if (recent?.length) return exception(db, m, 'duplicate_note', 'Tidy already texted this caller in the last 6 hours. Check the conversation before sending anything else.');
  // The agent's full note carries every detail the caller gave (home, yard, vehicle, frequency);
  // the parsed question is required, then the whole note is what the assistant reads.
  const asked = callerRequest(m);
  const note = raw.split('\n').filter((l) => !/^\s*(phone|tel|tel[eé]fono)\s*:/i.test(l) && !/TEXT\s*BACK/i.test(l)).join('\n').trim();
  const request = asked ? (note || asked) : '';
  if (!request) return exception(db, m, 'missing_question', 'The MAP note does not say what the caller asked. Reply to the customer yourself.');
  if (!preview) {
    const type = await lineType(phone);
    if (type && !['mobile', 'nonFixedVoip'].includes(type)) return exception(db, m, 'landline', `This number is a ${type} line and cannot receive texts. Call the customer instead.`);
  }

  const lang = p.language === 'es' ? 'es' : 'en';
  const history: SupportMsg[] = [{ role: 'user', content: request }];
  const context = `This person just CALLED Tidy (the phone answering service took the call) and asked Tidy to text them. ` +
    `The message above is what they asked on the call, written down by the answering-service agent. ` +
    `Reply in ${lang === 'es' ? 'Spanish (Miami Latin Spanish, tú; the lawn is always "grama", never "jardín" or "césped")' : 'English'}. Open by thanking them for calling Tidy, answer exactly what they asked, ` +
    `use every detail already in the note (home size, bathrooms, yard size, vehicle, frequency) and never ask for one that is already there; ask only for what is still missing for an exact price. Describe what a service includes only from Tidy's knowledge. Never promise a start date or availability. Do not add a sign-off; Tidy adds it when sending.`;
  const result = await runSupportAssistant(history, 'sms', lang, context);
  const confident = !result.escalate && result.confidence >= 0.7 && !!result.reply;
  if (!confident) return exception(db, m, result.review ? 'review_blocked' : 'needs_person', 'Tidy could not answer this safely on its own (unclear question, or a price the engine could not verify). Reply to the customer yourself.', result.reply);

  if (lang === 'es') result.reply = result.reply.replace(/\bjard[ií]n\b/gi, 'grama').replace(/\bc[eé]sped\b/gi, 'grama');
  if (preview) {
    // Test notes exercise the same conversation and digest writes; only the text itself is skipped.
    if (m.is_test) await recordTextBack(db, m, { convId: await openTextBackConversation(db, m, phone, request), phone, request, reply: result.reply, status: 'test_not_sent', confidence: result.confidence });
    await db.from('integration_logs').insert({ source: 'internal', event: 'map-textback', status: 'success', error_message: null, detail: { map_message_id: m.id, test: true, mode, lang, draft: result.reply } }).then(() => {}, () => {});
    return { sent: false, reason: 'preview', draft: result.reply };
  }

  const convId = await openTextBackConversation(db, m, phone, request);

  const res = await vendorFetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-twilio-sms`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ to_phone_e164: phone, body: result.reply, idempotency_key: `map-textback:${m.id}`, template_name: 'map-textback', triggered_by: 'map-textback', message_purpose: 'customer_transactional' }),
  });
  const out = await res.json().catch(() => ({})) as { sent?: boolean; queued?: boolean; error?: string; skipped?: string; message_sid?: string | null };
  const sent = res.ok && (out.sent === true || out.queued === true);
  const status = out.queued ? 'queued_for_texting_window' : sent ? 'sent' : `send_failed:${String(out.error ?? out.skipped ?? res.status).slice(0, 80)}`;
  if (!sent) return exception(db, m, 'send_failed', `The text could not be sent (${status}).`, result.reply);
  await recordTextBack(db, m, { convId, phone, request, reply: result.reply, status, sid: out.message_sid, confidence: result.confidence });
  await db.from('integration_logs').insert({ source: 'internal', event: 'map-textback', status: 'success', error_message: null, detail: { map_message_id: m.id, status } }).then(() => {}, () => {});
  return { sent: true, reason: status };
}
