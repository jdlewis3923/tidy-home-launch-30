// The three choices under a priced chat reply (owner, Dec 30 2026). The browser sends back the facts it was quoted on;
// the price is always computed again here by the quote engine, so nothing typed in the browser can set a price.
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { quote, type QuoteFacts } from '../_shared/quote-engine.ts';
import { bookOptions, CHAT_SMS_CONSENT, CHAT_SMS_CONSENT_VERSION, planLines, quoteReleaseAt, quoteText } from '../_shared/chat-next-step.ts';
import { sizeKnown } from '../_shared/callback-rules.ts';
import { raiseCallback, type CallbackLead } from '../_shared/owner-callback.ts';
import { isTestLead } from '../_shared/first-reply-rules.ts';
import { queueSms } from '../_shared/sms-window.ts';
import { toGsm } from '../_shared/gsm.ts';
import { callerIp } from '../_shared/rate-limit.ts';

// deno-lint-ignore no-explicit-any
type DB = any;
const cad = z.enum(['monthly', 'biweekly', 'weekly']).nullish();
const num = z.number().positive().max(50000).nullish();
const Facts = z.object({
  zip: z.string().regex(/^\d{5}$/), services: z.array(z.enum(['cleaning', 'lawn', 'car'])).max(3).default([]), home_sqft: num, bedrooms: num, bathrooms: num,
  cleaning_cadence: cad, lawn_sqft: num, lawn_size: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullish(), lawn_cadence: cad,
  vehicle: z.enum(['sedan', 'coupe', 'suv', 'crossover', 'truck', 'suv3row', 'van']).nullish(), founding_eligible: z.boolean().optional(),
});
const phone = z.string().max(30).transform((v) => v.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')).refine((d) => /^[2-9]\d{2}[2-9]\d{6}$/.test(d), 'phone').transform((d) => `+1${d}`);
const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('enroll'), visitor_id: z.string().min(3).max(100), lang: z.enum(['en', 'es']).default('en'), facts: Facts, name: z.string().trim().min(2).max(120), phone, src: z.string().max(60).optional(), internal: z.boolean().default(false) }),
  z.object({ action: z.literal('text_quote'), visitor_id: z.string().min(3).max(100), lang: z.enum(['en', 'es']).default('en'), facts: Facts, phone, consent: z.literal(true), consent_text: z.string().max(400), src: z.string().max(60).optional(), internal: z.boolean().default(false) }),
]);
const TEST_PHONE = '+18554760952';
export const isTestVisit = (p: { src?: unknown; internal?: unknown; phone?: unknown; name?: unknown }) =>
  p.src === 'claude-test' || p.internal === true || p.phone === TEST_PHONE || /^test\b/i.test(String(p.name ?? ''));

const stamp = () => `${new Date().toLocaleString('sv-SE', { timeZone: 'America/New_York' }).slice(0, 16)} ET`;
type Out = { status: number; body: Record<string, unknown> };
const need = <T extends { error: { message: string } | null }>(what: string, r: T): T => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r; };

export async function handleNextStep(db: DB, raw: unknown, req: Request): Promise<Out> {
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return { status: 400, body: { error: 'validation_failed', fields: parsed.error.flatten().fieldErrors } };
  const b = parsed.data, es = b.lang === 'es', test = isTestVisit({ ...b, name: b.action === 'enroll' ? b.name : '' });
  const { data: conv } = need('conversation', await db.from('support_conversations').select('id, customer_name').eq('channel', 'web').eq('visitor_id', b.visitor_id).maybeSingle());
  if (!conv) return { status: 404, body: { error: 'conversation_not_found' } };
  const { data: open } = await db.rpc('founding_offer_open', { _zip: b.facts.zip });
  const facts: QuoteFacts = { ...b.facts, founding_eligible: open === true }, q = quote(facts);
  if (q.in_area !== true) return { status: 400, body: { error: 'outside_service_area' } };
  const text = b.action === 'text_quote';
  if (text && b.consent_text !== CHAT_SMS_CONSENT[b.lang]) return { status: 400, body: { error: 'consent_text_mismatch' } };

  const { data: contacts } = need('contact', await db.from('contacts').select('id, sms_stopped').eq('phone', b.phone).limit(1));
  const stopped = contacts?.[0]?.sms_stopped === true;
  if (text && stopped) return { status: 409, body: { error: 'opted_out' } }; // STOP always wins over a new checkbox
  if (text) {
    const since = new Date(Date.now() - 86400000).toISOString();
    const { count } = need('limit', await db.from('sms_outbox').select('id', { count: 'exact', head: true }).eq('to_phone_e164', b.phone).eq('template_name', 'web_chat_quote').gte('created_at', since));
    if ((count ?? 0) >= 3) return { status: 429, body: { error: 'too_many' } };
  }

  // ---- Lead (one per phone) ----
  const src = b.src === 'claude-test' ? 'claude-test' : 'web_chat';
  const lines = planLines(q, facts, false), options = bookOptions(q, facts, es, src), size = sizeKnown(facts);
  const now = new Date(), url = options[0]?.url ?? null, name = b.action === 'enroll' ? b.name : null;
  const SEL = 'id, first_name, last_name, phone, zip, lang, sms_consent, source, details';
  // A test visit never touches a real customer's record, and a real visit never reuses a test one.
  const { data: same } = need('lead lookup', await db.from('leads').select(SEL).eq('phone', b.phone).order('created_at', { ascending: false }).limit(10));
  let lead: CallbackLead | null = (same as CallbackLead[]).find((l) => isTestLead(l) === test) ?? null;
  const d = (lead?.details ?? {}) as Record<string, unknown>, p = (d.pipeline ?? {}) as Record<string, unknown>;
  const details = {
    ...d, services_answer: facts.services?.join(', ') || d.services_answer || null, ...(size !== 'not known' ? { size } : {}), conversation_id: conv.id, booking_link: url,
    ...(test ? { is_test: true } : {}),
    pipeline: {
      followups_sent: 0, ...p, status: q.lines.length ? 'quoted' : 'qualifying', quote: lines.join(' | '), last_inbound_at: now.toISOString(),
      next_action: text ? (p.next_action === 'Assisted enrollment' ? p.next_action : 'Await reply to the quote text') : 'Assisted enrollment', next_action_at: new Date(now.getTime() + (text ? 86400000 : 0)).toISOString(),
      history: [...(Array.isArray(p.history) ? p.history : []), `${stamp()} web chat: ${text ? 'asked for the quote by text (consent given)' : 'asked Customer Care to help them enroll'}`],
    },
  };
  const [first, ...last] = (name ?? 'Web chat visitor').split(/\s+/);
  const base = { zip: facts.zip, lang: b.lang, details, ...(text ? { sms_consent: true } : {}) };
  const saved = lead
    ? await db.from('leads').update({ ...base, ...(name ? { first_name: first, last_name: last.join(' ') || null } : {}) }).eq('id', lead.id).select(SEL).single()
    : await db.from('leads').insert({ ...base, first_name: name ? first : 'Web chat visitor', last_name: name ? last.join(' ') || null : null, phone: b.phone, source: 'web_chat', user_agent: req.headers.get('user-agent')?.slice(0, 300) ?? null, page_url: '/chat' }).select(SEL).single();
  need('lead', saved);
  lead = saved.data as CallbackLead;
  // A contact row must exist, or a later STOP from this number would have nowhere to be saved.
  const mark = { ...(text && !test ? { sms_service: true } : {}), ...(test && !contacts?.length ? { is_test: true } : {}) };
  const { data: known } = need('contact', await db.from('contacts').select('id').eq('phone', b.phone).limit(1));
  if (!known?.length) need('contact', await db.from('contacts').insert({ phone: b.phone, first_name: name ? first : null, zip: facts.zip, lang: b.lang, source: 'web_chat', email_marketing: false, ...mark }));
  else if (Object.keys(mark).length) need('contact', await db.from('contacts').update(mark).eq('id', known[0].id));
  if (name && !test) await db.from('support_conversations').update({ customer_name: name }).eq('id', conv.id);
  const linkRow = {
    first_name: name ? first : null, phone: b.phone, zip: facts.zip, lang: b.lang, url: url ?? '', is_test: test,
    lines: q.lines.map((l) => ({ service: l.service === 'car' ? 'detailing' : l.service, cadence: l.service === 'car' ? null : l.cadence, monthly: l.options.length === 1 ? l.options[0].monthly : null, label: l.size_name })),
    total_cents: q.monthly_total === null ? null : q.monthly_total * 100, estimate: { source: 'web_chat', conversation_id: conv.id, lead_id: lead.id, facts },
  };

  if (b.action === 'enroll') {
    need('quote link', await db.from('quote_links').insert({ ...linkRow, channels: [] }));
    const { data: said } = await db.from('support_messages').select('body').eq('conversation_id', conv.id).eq('sender_type', 'customer').order('created_at', { ascending: false }).limit(1);
    const alerted = await raiseCallback(db, { lead, reason: 'assisted_enrollment', facts, asked: said?.[0]?.body ?? null, test, ref: `assisted_enrollment:${conv.id}` });
    if (!alerted) throw new Error('alert not saved');
    return { status: 200, body: { ok: true, lead_id: lead.id } };
  }

  need('consent', await db.from('user_consents').insert({
    kind: 'sms', version: CHAT_SMS_CONSENT_VERSION, wording: CHAT_SMS_CONSENT[b.lang], granted: true, phone: b.phone, source: 'web_chat', lang: b.lang, is_test: test,
    context: { lead_id: lead.id, conversation_id: conv.id }, ip: callerIp(req), user_agent: req.headers.get('user-agent'),
  }));
  const at = quoteReleaseAt(now), body = toGsm(quoteText(q, facts, es, open === true, src), b.lang);
  const plan = [facts.zip, ...(facts.services ?? []), facts.home_sqft, facts.bathrooms, facts.cleaning_cadence, facts.lawn_size, facts.lawn_sqft, facts.lawn_cadence, facts.vehicle, b.lang].join('-');
  const row = { to_phone_e164: b.phone, body, idempotency_key: `web-chat-quote:${b.phone}:${now.toISOString().slice(0, 10)}:${plan}`, template_name: 'web_chat_quote', triggered_by: 'chat-message' };
  // Tests are written to the outbox as dry_run: visible there, never sent.
  const sent = test
    ? await db.from('sms_outbox').upsert({ ...row, status: 'dry_run', queued_reason: 'web_chat_quote_test', release_after: at.toISOString() }, { onConflict: 'idempotency_key', ignoreDuplicates: true }).then((r: { error: { message: string } | null }) => ({ queued: !r.error, error: r.error?.message }))
    : await queueSms(db, row, 'web_chat_quote', at);
  if (!sent.queued) throw new Error(`quote text: ${sent.error}`);
  need('quote link', await db.from('quote_links').insert({ ...linkRow, channels: ['sms'], sms_status: test ? 'dry_run' : at > now ? 'queued_for_window' : 'queued' }));
  return { status: 200, body: { ok: true, lead_id: lead.id, held: at.getTime() - now.getTime() > 60000 } };
}
