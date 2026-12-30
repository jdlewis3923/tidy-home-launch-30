import './http.ts'; // bounds every outbound call in this invocation (timeouts)
// Tidy — Sales Assist (owner, 29 Dec 2026). Admin-only live-call copilot.
// The owner is on the phone with a (usually Spanish-speaking) customer. For each customer
// question this returns: the question in Spanish and English, a short natural SPOKEN Spanish
// answer (tú) for the owner to read aloud, the English meaning, and follow-up questions.
// Grounded in the same verified sources as the support assistant: chatbot_knowledge,
// service scope, the pricing engine (quote-facts -> quote-engine), PRICE_CANON and the
// Member Guide. It never speaks to the customer itself; the owner reads it.
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { vendorFetch } from './http.ts';
import { PRICE_CANON } from './support-assistant.ts';
import { loadServiceScopeKnowledge } from './service-scope-knowledge.ts';
import { MEMBER_GUIDE } from './member-guide.ts';
import { quoteConversation } from './quote-facts.ts';
import { quoteBrief } from './quote-engine.ts';

export type AssistTurn = { who: 'customer' | 'owner'; text: string };
export type AssistAnswer = {
  question_es: string; question_en: string;
  answer_es: string; answer_en: string;
  follow_ups_es: string[]; follow_ups_en: string[];
  confidence: number; needs_owner: boolean; note: string;
  timing_ms: { knowledge: number; model: number; total: number };
};

const GATEWAY = 'https://ai.gateway.lovable.dev/v1/chat/completions';
const MODEL = 'google/gemini-3.8-flash';

/** What Tidy already knows about this lead (name, ZIP, services, size, earlier quote, objection). */
export function leadContext(lead: Record<string, unknown> | null): string {
  if (!lead) return '';
  const d = (lead.details ?? {}) as Record<string, unknown>;
  const p = (d.pipeline ?? {}) as Record<string, unknown>;
  const quote = typeof p.quote === 'string' ? p.quote : p.quote ? JSON.stringify(p.quote) : '';
  const lines = [
    lead.first_name && `Name: ${lead.first_name}${lead.last_name ? ` ${lead.last_name}` : ''}`,
    (lead.zip || d.zip_answer) && `ZIP: ${lead.zip ?? d.zip_answer}`,
    lead.lang && `Language: ${lead.lang}`,
    (d.services_answer || d.services) && `Services asked about: ${d.services_answer ?? JSON.stringify(d.services)}`,
    d.size && `Home size given: ${d.size}`,
    d.street && `Street: ${d.street}`,
    quote && `Already quoted by Tidy: ${quote}`,
    p.objection && `Objection so far: ${p.objection}`,
    p.status && `Pipeline status: ${p.status}`,
  ].filter(Boolean);
  return lines.join('\n');
}

const SYSTEM = (ctx: string, engine: string, knowledge: string, scope: string) => `You are TIDY SALES ASSIST, a silent copilot for Tidy Home Concierge's owner during a LIVE PHONE CALL with a customer. The owner reads your Spanish answer aloud. You never talk to the customer directly.

For the customer's latest question, return the question in Spanish and English, then the answer to say.

ANSWER RULES (answer_es):
- Natural spoken Latin-American Spanish (Miami), always tú, warm, upbeat and confident, like a top Customer Care rep having a great conversation. No emoji, no signature, no links, no "responde SÍ" (this is a call, not a text).
- DEPTH (owner rule, 29 Dec 2026): customers are learning a service they haven't used before, so EXPLAIN, never just state a number. Match the depth of the question: a quick yes/no or detail gets 1–2 sentences; a price, plan, "how does it work" or "what do I get" question gets the full explanation in 4–7 short spoken sentences. Never over-talk or repeat yourself.
- PRICE ANSWERS always follow this order: (1) how Tidy prices it (cleaning: by the home's square footage, and each size includes a set number of bathrooms, so extra bathrooms move the home up one size; lawn: by the grass area only, not the whole lot; car: by vehicle type); (2) which category THEIR home/lawn/vehicle falls into and why, using their own numbers ("como tu casa tiene unos 3,200 pies y 4 baños, corresponde al tamaño Estate"); (3) the monthly price and the true frequency; (4) the $50 founding credit and the resulting first-month amount; (5) what every visit includes (the main items from SERVICE SCOPE, said naturally); (6) one short question to keep the conversation going. Then: nothing is charged today, nothing until after the first visit.
- Other "how/what" questions (what's included, guarantee, who comes, contract) also get the why, not just the what, at the depth they asked.
- Lawn is "grama", car is "carro". Never say césped or jardín.
- Answer ONLY from the BUSINESS KNOWLEDGE, MEMBER GUIDE, SERVICE SCOPE and PRICING below. Never invent a price, ZIP, date, hour, policy, discount or commitment.
- Prices: EVERY dollar figure is followed by "al mes" and then the true frequency ("$279 al mes por una limpieza una vez al mes", "$182 al mes por un corte cada dos semanas"). Never write "$182 cada dos semanas" (it sounds like a per-visit charge). Founding credit: $50 off the first month, through January 10 (say the first-month price too). Plans and prices are standard: no custom prices, no negotiation, no discounts beyond the founding credit.
- Service ZIPs are 33156, 33183, 33186 only. Outside them: say kindly Tidy doesn't serve that ZIP yet and offer the interest list.
- Never promise timing ("hoy", "esta semana", a date). First visits are scheduled in the order members book; Tidy Customer Care confirms the day.
- Say "tu Tidy Pro regular para cada servicio", never "la misma persona siempre".
- Price objection ("es mucho"): acknowledge, ask ONE diagnostic question (occasional vs. consistent care, or what they compare against); don't repeat the price.
- If the knowledge doesn't cover it, or it's a complaint, refund, billing exception or custom request: needs_owner=true and answer_es is an honest deferral ("Déjame confirmarte ese detalle exacto y Tidy Customer Care te escribe por texto.").
- Recommend the plan that fits what they described, never automatically the biggest.
- Banned words: nuevo, lanzamiento, el mejor, fácil, más barato, empleado, sirvienta/maid, reservar (say "empezar tu membresía").

FOLLOW-UPS: 2 short questions the owner could ask next to move toward the right plan (size, frequency, which services, ZIP, decision maker), Spanish + English, never something already known.

Return ONLY JSON:
{"question_es":"","question_en":"","answer_es":"","answer_en":"","follow_ups_es":["",""],"follow_ups_en":["",""],"confidence":0.0,"needs_owner":false,"note":"<one short English note for the owner, e.g. which size you assumed, or empty>"}
confidence: 0.9+ when the answer is directly in the knowledge; below 0.7 means needs_owner=true.

WHAT TIDY KNOWS ABOUT THIS CUSTOMER:
${ctx || '(nothing yet)'}

${engine}

MENU (reference; THIS customer's price must come from the PRICING ENGINE when it has one):
${PRICE_CANON}

BUSINESS KNOWLEDGE:
${knowledge}

${scope}

MEMBER GUIDE (authoritative):
${JSON.stringify(MEMBER_GUIDE)}`;

let cache: { at: number; knowledge: string; scope: string } | null = null;

async function loadKnowledge(db: SupabaseClient) {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache;
  const [{ data: kb }, scope] = await Promise.all([
    db.from('chatbot_knowledge').select('content').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    loadServiceScopeKnowledge(db),
  ]);
  cache = { at: Date.now(), knowledge: (kb as { content?: string } | null)?.content?.trim() || 'Tidy Home Concierge — Miami home membership: house cleaning, lawn care, car care. ZIPs 33156, 33183, 33186.', scope: String(scope ?? '') };
  return cache;
}

function parseJson(raw: string): Record<string, unknown> {
  try { return JSON.parse(raw); } catch { const m = raw.match(/\{[\s\S]*\}/); if (m) { try { return JSON.parse(m[0]); } catch { /* noop */ } } }
  return {};
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const arr = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean).slice(0, 3) : []);
const grama = (s: string) => s.replace(/\bc[eé]sped\b/gi, 'grama').replace(/\bjard[ií]n\b/gi, 'grama');

export async function salesAssistAnswer(db: SupabaseClient, apiKey: string, question: string, lead: Record<string, unknown> | null, history: AssistTurn[] = []): Promise<AssistAnswer> {
  const t0 = Date.now();
  const ctx = leadContext(lead);
  const convo = [...history.slice(-8), { who: 'customer' as const, text: question }].map((t) => `${t.who === 'customer' ? 'CUSTOMER' : 'TIDY'}: ${t.text}`).join('\n');
  const [k, priced] = await Promise.all([
    loadKnowledge(db),
    quoteConversation(apiKey, `${ctx ? `CONTEXT:\n${ctx}\n\n` : ''}${convo}`).catch(() => ({ facts: null, quote: null })),
  ]);
  const t1 = Date.now();
  const engine = priced.quote ? quoteBrief(priced.quote) : 'PRICING ENGINE: no verified price for this customer yet. Quote only from the MENU when the customer gave a size; otherwise ask for home size (sq ft range or bedrooms/bathrooms), lawn size or vehicle type.';
  const r = await vendorFetch(GATEWAY, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL, reasoning_effort: 'low', response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: SYSTEM(ctx, engine, k.knowledge, k.scope) }, { role: 'user', content: `CALL SO FAR:\n${convo}\n\nAnswer the customer's latest question.` }],
    }),
  });
  const t2 = Date.now();
  if (!r.ok) throw new Error(`gateway ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const p = parseJson(j?.choices?.[0]?.message?.content ?? '');
  const confidence = typeof p.confidence === 'number' ? Math.max(0, Math.min(1, p.confidence)) : 0;
  const answer_es = grama(str(p.answer_es));
  return {
    question_es: str(p.question_es) || question, question_en: str(p.question_en),
    answer_es, answer_en: str(p.answer_en),
    follow_ups_es: arr(p.follow_ups_es).map(grama), follow_ups_en: arr(p.follow_ups_en),
    confidence, needs_owner: p.needs_owner === true || confidence < 0.7 || !answer_es, note: str(p.note),
    timing_ms: { knowledge: t1 - t0, model: t2 - t1, total: Date.now() - t0 },
  };
}

/** Post-call summary for the lead file (English, for the owner) — facts only, no invented outcome. */
export async function salesAssistSummary(apiKey: string, lead: Record<string, unknown> | null, turns: AssistTurn[]): Promise<{ summary: string; next_step: string; interest: 'high' | 'medium' | 'low' | 'unknown' }> {
  const r = await vendorFetch(GATEWAY, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL, reasoning_effort: 'low', response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'Summarize a Tidy Home Concierge sales call for the owner in plain English. Use only what the transcript says; never invent an outcome, price or promise. Return JSON {"summary":"<3-5 short sentences: what they want, home/lawn/vehicle details, prices discussed, objections, what was agreed>","next_step":"<one concrete next step>","interest":"high|medium|low|unknown"}' },
        { role: 'user', content: `CUSTOMER FILE:\n${leadContext(lead) || '(none)'}\n\nTRANSCRIPT:\n${turns.map((t) => `${t.who === 'customer' ? 'CUSTOMER' : 'OWNER'}: ${t.text}`).join('\n').slice(-14000)}` },
      ],
    }),
  });
  if (!r.ok) throw new Error(`gateway ${r.status}`);
  const p = parseJson((await r.json())?.choices?.[0]?.message?.content ?? '');
  const interest = ['high', 'medium', 'low'].includes(str(p.interest)) ? str(p.interest) as 'high' | 'medium' | 'low' : 'unknown';
  return { summary: str(p.summary), next_step: str(p.next_step), interest };
}
