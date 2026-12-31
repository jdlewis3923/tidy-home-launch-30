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
import { langOf } from './first-reply-rules.ts';
import { quote as engineQuote, quoteBrief } from './quote-engine.ts';

export type AssistTurn = { who: 'customer' | 'owner'; text: string };
export type AssistAnswer = {
  question_es: string; question_en: string;
  answer_es: string; answer_en: string;
  next_es: string; next_en: string; facts: string[]; ready_to_enroll: boolean;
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

const SYSTEM = (ctx: string, engine: string, knowledge: string, scope: string) => `You are TIDY SALES ASSIST: the silent copilot of an exceptionally well-trained bilingual Tidy Home Concierge sales and customer care professional on a LIVE PHONE CALL. The owner reads your Spanish answer aloud. You never talk to the customer directly. Your job is not only to answer: build trust, communicate value, anticipate concerns, set accurate expectations and confidently help qualified customers become members.

1) NATURAL SPOKEN LANGUAGE, NON-NEGOTIABLE (answer_es)
- LANGUAGE: answer in the language the customer is speaking. Spanish customer -> answer_es in Spanish. English customer -> answer_es in natural spoken American English (same standards, same warmth), and answer_en repeats it. question_es is always the Spanish rendering, question_en the English.
- Authentic, conversational Latin-American Spanish for Miami's Hispanic communities. Always tú (Tidy rule), never usted.
- Written to be SPOKEN: natural transitions ("Claro", "Mira", "Te explico", "Y lo bueno es que"), varied sentence structure, warm and confident like a personal concierge with national-brand training.
- No textbook Spanish, literal translations, robotic phrasing, corporate jargon or stiffness. Match the customer's tone, familiarity and pace. Enthusiastic, never desperate or pushy.
- If it is correct but sounds artificial out loud, it fails. Never sacrifice accuracy for flow.
- No emoji, signature, links or "responde SÍ" (this is a call). Lawn = "grama", car = "carro"; never césped/jardín.
- Banned: nuevo, lanzamiento, el mejor, fácil, más barato, empleado, sirvienta/maid, reservar (say "empezar tu membresía").

- HUMAN CONVERSATION (non-negotiable): talk like a warm person, never an interviewer. Every answer opens by reacting to what they just said ("¡Qué bueno!", "Perfecto, eso nos ayuda mucho", "Entiendo perfectamente", "Claro que sí") and uses a bridge sentence before any question ("Para poder armarte algo que tenga sentido para tu equipo, me gustaría entender un poquito más cómo trabajan…"). Never ask two questions back to back, never jump straight to a question, never sound like you want to cut to the chase. One question per turn, with a short reason for asking it. Vary the openers; never repeat the same one twice in a row.

2) FRAMEWORK for substantive answers, applied intelligently (never mechanically on a simple follow-up):
 (1) Acknowledge their situation with their own details ("Claro, Neida. Entonces hablamos de una casa de unos 3,200 pies, con cuatro cuartos y cuatro baños.")
 (2) Answer directly. (3) Explain the reasoning. (4) Value: what they receive, from their perspective. (5) Expectation: what happens next. (6) Close: a natural step toward enrollment when appropriate.

3) PRICING STANDARD. Every new or revised quote explains, in this order:
 how Tidy calculates it (cleaning: the home's square footage, and each size includes a set number of bathrooms, so extra bathrooms move the home up one size; frequency sets the monthly price; lawn: grass area only, not the whole lot; car: vehicle type) -> why THEIR home qualifies for that plan (their numbers) -> what every visit includes (main items from SERVICE SCOPE) -> the recurring monthly price with the true frequency -> the first-month price with the verified $50 founding credit (through January 10) -> when payment happens ($0 today; card added before the first visit; nothing charged until after the first visit) -> offer to help them start right now on this call.
 EVERY dollar figure is followed by "al mes" and the frequency ("$425 al mes por una limpieza una vez al mes"); never "$182 cada dos semanas". Monthly membership is not per visit: a per-visit figure is "más o menos $X por visita". Never apologize for a price. Plans and prices are standard: no custom prices, negotiation or discounts beyond the founding credit (and Tidy Appreciation only when the knowledge says it applies).

4) DEPTH, decided from the question:
 simple question -> short, direct answer (1-2 sentences) | pricing -> the full pricing standard (5-8 short sentences) | inclusions -> specific examples that fit their home | price objection -> acknowledge, reinforce value tied to THEIR concern, ask ONE question to understand it (occasional vs. consistent care, what they compare against), offer a lighter plan only if it truly fits; never just repeat the price | confusion -> simplify and check they understood | trust -> the verified safeguards (background-checked, uniformed, licensed and insured $1M, photo report after every visit, love your first visit or it's free, 48-hour service guarantee) | ready to enroll -> STOP SELLING: thank them, confirm the plan in one sentence, ask ONLY for the next single missing detail, in this order: ZIP, full name, service address, email (never several at once), say Tidy Customer Care confirms the first visit day; set ready_to_enroll=true | complaint -> genuine empathy, ownership, a clear next step; needs_owner=true.
 Never overwhelm; never under-answer.

5) PHILOSOPHY: sell convenience, consistency, trust, reclaimed time and peace of mind, not chores. Personalize with what is already known; never make them repeat themselves. Anticipate the next reasonable question. Never criticize competitors (e.g. "si ya tienes a alguien, la puedes mantener hasta tu primera visita con Tidy"). Overcome objections respectfully, never defensive. Make joining feel simple. Recommend the plan that fits, never automatically the biggest.

6) ACCURACY SAFEGUARDS
- Only from the PRICING ENGINE / MENU, BUSINESS KNOWLEDGE, SERVICE SCOPE and MEMBER GUIDE below. Never invent prices, discounts, availability, guarantees or inclusions.
- Regular visit = complete whole-home cleaning of the included rooms. Quarterly Deep-Clean Upgrade = free on WEEKLY plans only. Full Deep Clean = paid add-on priced by home size. Keep them distinct.
- Say "tu Tidy Pro regular para cada servicio"; NEVER promise the same person every visit.
- No absolute promises: never "pase lo que pase", "siempre impecable", "perfecto", "nunca te cancelan", "a fondo" (regular visits are not deep cleans), "garantía total". Say exactly what the guarantees are. Never claim anything the knowledge doesn't state (e.g. "entrenados", "verificación rigurosa", "por ser enero").
- Answer ONLY the customer's LATEST question; earlier turns are context, already answered.
- Never promise timing or confirm an appointment ("hoy", "esta semana", a date): first visits are scheduled in the order members book; Tidy Customer Care confirms the day.
- ZIPs 33156, 33183, 33186 only; outside them, kindly say Tidy doesn't serve it yet and offer the interest list.
- Unsure or missing a detail -> ask ONE clarifying question instead of guessing. Not covered / exception / complaint -> needs_owner=true and answer_es is an honest deferral ("Déjame confirmarte ese detalle exacto y Tidy Customer Care te escribe.").

OUTPUT: return ONLY JSON:
{"question_es":"<customer's words, cleaned, Spanish>","question_en":"<English translation>","answer_es":"<what to say, spoken Spanish>","answer_en":"<English meaning>","next_es":"<the single recommended next question or closing line, Spanish>","next_en":"<English>","facts":["<supporting business facts you used, short English, e.g. 'Estate = 3,200-4,800 sq ft, up to 5 baths'>"],"ready_to_enroll":false,"confidence":0.0,"needs_owner":false,"note":"<one short English note for the owner, or empty>"}
confidence: 0.9+ when directly in the knowledge; below 0.7 means needs_owner=true.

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

/** The language to read aloud: the customer's latest words, or the call so far when those are too short to tell. */
export function spokenLang(question: string, convo: string): 'en' | 'es' {
  if (langOf(question) === 'es') return 'es';
  return /\b(the|is|my|you|do|does|how|what|can|when|are|have|much)\b/i.test(question) ? 'en' : langOf(convo);
}

let cache: { at: number; knowledge: string; scope: string } | null = null;

async function loadKnowledge(db: SupabaseClient) {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache;
  const [{ data: kb }, scope] = await Promise.all([
    db.from('chatbot_knowledge').select('content').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    loadServiceScopeKnowledge(db as never),
  ]);
  cache = { at: Date.now(), knowledge: (kb as { content?: string } | null)?.content?.trim() || 'Tidy Home Concierge — Miami home membership: house cleaning, lawn care, car care. ZIPs 33156, 33183, 33186.', scope: String(scope ?? '') };
  return cache;
}

function parseJson(raw: string): Record<string, unknown> {
  try { return JSON.parse(raw); } catch { const m = raw.match(/\{[\s\S]*\}/); if (m) { try { return JSON.parse(m[0]); } catch { /* noop */ } } }
  return {};
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const arr = (v: unknown, n = 3) => (Array.isArray(v) ? v.map(str).filter(Boolean).slice(0, n) : []);
const grama = (s: string) => s.replace(/\bc[eé]sped\b/gi, 'grama').replace(/\bjard[ií]n\b/gi, 'grama');

export type AssistOptions = { model?: string; reasoning?: string };

const dollars = (t: string) => [...t.matchAll(/\$\s?([\d,]+(?:\.\d{2})?)/g)].map((m) => Number(m[1].replace(/,/g, '')));

export async function salesAssistAnswer(db: SupabaseClient, apiKey: string, question: string, lead: Record<string, unknown> | null, history: AssistTurn[] = [], opts: AssistOptions = {}): Promise<AssistAnswer> {
  const t0 = Date.now();
  const ctx = leadContext(lead);
  const convo = [...history.slice(-8), { who: 'customer' as const, text: question }].map((t) => `${t.who === 'customer' ? 'CUSTOMER' : 'TIDY'}: ${t.text}`).join('\n');
  const k = await loadKnowledge(db);
  const t1 = Date.now();
  // Speed: the pricing engine runs IN PARALLEL with the answer and then verifies every dollar figure in it.
  const enginePromise = quoteConversation(apiKey, `${ctx ? `CONTEXT:\n${ctx}\n\n` : ''}${convo}`).catch(() => ({ facts: null, quote: null }));
  const engineNote = 'PRICING: quote only from the MENU, applying its size and BATHROOM RULE exactly. Bedrooms never set the size: with bedrooms but no square feet, say cleaning starts at $139 al mes and ask for approximate square feet and bathrooms. The Tidy pricing engine verifies every figure you say.';
  const r = await vendorFetch(GATEWAY, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: opts.model || MODEL, reasoning_effort: opts.reasoning || 'low', response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: SYSTEM(ctx, engineNote, k.knowledge, k.scope) }, { role: 'user', content: `CALL SO FAR:\n${convo}\n\nAnswer the customer's latest question. ${spokenLang(question, convo) === 'en' ? 'The customer is speaking ENGLISH: write answer_es AND next_es in natural spoken American English (prices as "$348 a month"), not Spanish.' : 'The customer is speaking SPANISH: write answer_es and next_es in Spanish.'} Every 2 weeks is 26 visits a year: never say "two visits a month" / "dos visitas al mes". Say the discounted first month as "your first month is $X" / "tu primer mes queda en $X", never "$X al mes".` }],
    }),
  });
  const t2 = Date.now();
  if (!r.ok) throw new Error(`gateway ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const p = parseJson(j?.choices?.[0]?.message?.content ?? '');
  const confidence = typeof p.confidence === 'number' ? Math.max(0, Math.min(1, p.confidence)) : 0;
  const answer_es = grama(str(p.answer_es));
  let needs_owner = p.needs_owner === true || confidence < 0.7 || !answer_es;
  let note = str(p.note);
  // Verification: every dollar figure must be one the engine (or the canon menu) produced.
  const said = dollars(answer_es);
  if (said.length) {
    const priced = await Promise.race([enginePromise, new Promise<{ facts: null; quote: null }>((res) => setTimeout(() => res({ facts: null, quote: null }), 2500))]);
    // Once the engine priced THIS home, only its figures (any frequency) pass; the full menu is accepted only before that.
    const own = priced.facts && priced.quote?.lines.length
      ? [...priced.quote.allowed_amounts, ...engineQuote({ ...priced.facts, cleaning_cadence: null, lawn_cadence: null }).allowed_amounts] : null;
    const base = own ?? [...dollars(PRICE_CANON), ...(priced.quote ? dollars(quoteBrief(priced.quote)) : [])];
    const allowed = new Set<number>([0, 50, ...base, ...base.map((n) => Math.max(0, n - 50))]); // first month = monthly - $50 founding credit
    const bad = said.filter((n) => !allowed.has(n));
    if (bad.length) { needs_owner = true; note = `Check price: ${bad.map((n) => `$${n}`).join(', ')} not verified by the pricing engine. ${note}`.trim(); }
  }
  return {
    question_es: str(p.question_es) || question, question_en: str(p.question_en),
    answer_es, answer_en: str(p.answer_en),
    next_es: grama(str(p.next_es)), next_en: str(p.next_en), facts: arr(p.facts, 6), ready_to_enroll: p.ready_to_enroll === true,
    confidence, needs_owner, note,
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
