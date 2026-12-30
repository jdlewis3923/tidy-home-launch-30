// Raises the owner's "call this lead" alert: who, what they asked, the engine's prices and a one-tap Sales Assist link.
import { extractFacts } from './quote-facts.ts';
import type { QuoteFacts } from './quote-engine.ts';
import { callbackTier, cleaningMenu, lawnMenu, REASON_LINE, sizeKnown, verifiedPrices, type CallbackReason } from './callback-rules.ts';
import { isTestLead } from './first-reply-rules.ts';

// deno-lint-ignore no-explicit-any
type DB = any;
export type CallbackLead = { id: string; first_name: string | null; last_name: string | null; phone: string; zip: string | null; lang: string | null; sms_consent?: boolean; source?: string; details: Record<string, unknown> | null };
const LEAD = 'id, first_name, last_name, phone, zip, lang, sms_consent, source, details';

export async function leadByPhone(db: DB, phone: string): Promise<CallbackLead | null> {
  const { data } = await db.from('leads').select(LEAD).eq('phone', phone).order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data ?? null;
}

/** Facts for pricing: the ones given, else read from the lead file and their own messages. */
async function readFacts(lead: CallbackLead, said: string): Promise<QuoteFacts | null> {
  const key = Deno.env.get('LOVABLE_API_KEY');
  if (!key) return null;
  const d = lead.details ?? {};
  const f = await extractFacts(key, `CONTEXT:\nZIP: ${lead.zip ?? d.zip_answer ?? 'unknown'}\nServices: ${d.services_answer ?? JSON.stringify(d.services ?? null)}\nHome size: ${d.size ?? d.home_size ?? 'unknown'}\n\nCUSTOMER: ${said}`);
  return f ? { ...f, zip: f.zip ?? lead.zip } : null;
}

export async function raiseCallback(db: DB, a: { lead: CallbackLead; reason: CallbackReason; asked?: string | null; facts?: QuoteFacts | null; test?: boolean; ref?: string }): Promise<boolean> {
  try {
    const { lead, reason } = a, d = lead.details ?? {};
    const test = a.test === true || isTestLead(lead);
    const asked = (a.asked || String(d.services_answer ?? '') || 'not recorded').replace(/\s+/g, ' ').trim();
    const f = a.facts ?? await readFacts(lead, asked);
    const name = [lead.first_name, lead.last_name].filter(Boolean).join(' ') || 'Customer', es = lead.lang === 'es';
    const service = f?.services?.length ? f.services.join(' + ') : String(d.services_answer ?? 'not known');
    const size = sizeKnown(f, typeof d.size === 'string' ? d.size : null), prices = verifiedPrices(f);
    const unsized = (s: string) => f?.services?.includes(s) && prices.some((p) => p.startsWith(`${s}, size not confirmed`));
    const { error } = await db.from('admin_alerts').upsert({
      alert_type: `callback_${reason}`, level: 'action', category: 'acquisition', tier: test ? 'dashboard' : callbackTier(),
      title: `${test ? '[TEST] ' : ''}Call ${name}${es ? ' in Spanish' : ''}: ${REASON_LINE[reason].toLowerCase()}`.slice(0, 200),
      body: [`Reason: ${REASON_LINE[reason]}`, `Name: ${name}`, `Phone: ${lead.phone}`, `Language: ${es ? 'Spanish' : 'English'}`, `ZIP: ${f?.zip ?? lead.zip ?? 'not known'}`, `Service: ${service}`, `Size known so far: ${size}`, `They asked: ${asked.slice(0, 600)}`, '', 'Verified prices:', ...prices,
        ...(unsized('cleaning') ? ['', 'Cleaning by square feet (extra bathrooms move up one size):', cleaningMenu()] : []), ...(unsized('lawn') ? ['', 'Lawn by grass area:', lawnMenu()] : [])].join('\n').slice(0, 5000),
      // The alert text is cut at 600 characters with the link last, so these lines stay short.
      what: `Call ${name}${es ? ' in Spanish' : ''}, ${lead.phone}`.slice(0, 110),
      why_today: `${REASON_LINE[reason]}. ZIP ${f?.zip ?? lead.zip ?? '?'}, ${service}, size ${size}. "${asked.slice(0, 70)}". ${prices[0]}`.slice(0, 290),
      if_ignored: 'They wait with no answer',
      action_label: 'Open Sales Assist', action_url: `/admin/sales-assist?lead=${lead.id}`,
      context: { lead_id: lead.id, phone: lead.phone, name, reason, is_test: test }, dedupe_key: `callback:${lead.id}:${a.ref ?? reason}`,
    }, { onConflict: 'dedupe_key', ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    return true;
  } catch (e) {
    console.error('[owner-callback]', e instanceof Error ? e.message : e);
    return false;
  }
}

/** A Spanish lead whose text did not arrive (carrier code 30006 and similar). STOP (21610) is a choice, not a failure. */
export async function spanishTextFailed(db: DB, phone: string, code: string | number | null): Promise<void> {
  if (!phone || String(code) === '21610') return;
  const lead = await leadByPhone(db, phone);
  const status = (lead?.details?.pipeline as { status?: string } | undefined)?.status;
  if (!lead || lead.lang !== 'es' || lead.details?.pro_prospect || ['opted_out', 'declined', 'booked'].includes(String(status))) return;
  const { data: stopped } = await db.from('contacts').select('id').eq('phone', phone).eq('sms_stopped', true).limit(1);
  if (stopped?.length) return;
  await raiseCallback(db, { lead, reason: 'text_undeliverable' });
}

/** Someone who asked for a call in Spanish by text or chat; saves them as a lead first when they are not one yet. */
export async function spanishCallRequest(db: DB, c: { phone: string | null; name: string | null; zip: string | null; asked: string; facts: QuoteFacts | null; channel: string; conversation_id: string; test: boolean }): Promise<void> {
  if (!c.phone) {
    const { error } = await db.from('admin_alerts').upsert({
      alert_type: 'callback_asked_for_call', level: 'action', category: 'acquisition', tier: c.test ? 'dashboard' : callbackTier(),
      title: 'Spanish chat visitor asked for a call, no phone yet', body: `They asked: ${c.asked.slice(0, 600)}\n\nVerified prices:\n${verifiedPrices(c.facts).join('\n')}`,
      what: 'Spanish chat visitor asked for a call, no phone yet', why_today: `"${c.asked.slice(0, 120)}". Reply in the chat for their number`, if_ignored: 'They leave the site',
      action_label: 'Open the chat', action_url: `/admin/inbox?c=${c.conversation_id}`, context: { conversation_id: c.conversation_id, is_test: c.test }, dedupe_key: `callback:conv:${c.conversation_id}`,
    }, { onConflict: 'dedupe_key', ignoreDuplicates: true });
    if (error) console.error('[owner-callback] no phone', error.message);
    return;
  }
  let lead = await leadByPhone(db, c.phone);
  if (!lead) {
    const { data, error } = await db.from('leads').insert({
      first_name: c.name?.split(/\s+/)[0] || 'Customer', last_name: c.name?.split(/\s+/).slice(1).join(' ') || null, phone: c.phone, zip: c.zip, source: c.channel === 'web' ? 'web_chat' : c.conversation_id.startsWith('map:') ? 'map_call' : 'sms_inbound', lang: 'es', sms_consent: false,
      details: { services_answer: c.facts?.services?.join(', ') || null, size: sizeKnown(c.facts), conversation_id: c.conversation_id, ...(c.test ? { is_test: true } : {}), pipeline: { status: 'qualifying', next_action: 'Owner to call (asked for a call)', next_action_at: new Date().toISOString(), followups_sent: 0, history: [`${new Date().toISOString().slice(0, 16)}Z asked for a call by ${c.channel}`] } },
    }).select(LEAD).single();
    if (error) { console.error('[owner-callback] lead', error.message); return; }
    lead = data as CallbackLead;
  }
  await raiseCallback(db, { lead: { ...lead, lang: 'es' }, reason: 'asked_for_call', asked: c.asked, facts: c.facts, test: c.test });
}
