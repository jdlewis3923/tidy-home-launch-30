// Tidy Sales desk (owner ask, Dec 24 2026): an intelligent sales department on top of the support assistant.
// - analyzeConversation: after every reply, records what the customer wants, their quote and value, intent,
//   buying signals and the objection (stated vs inferred; silence is never an objection), out-of-area demand.
// - buildFollowup: personalized 24h / 72h follow-ups for quiet quotes (reviewed before send; off until approved).
// - scoreConversation: nightly quality score on six criteria with the missed opportunity and a fix.
// - weeklyLearning: booked vs not-booked comparison -> recommendations for the owner's approval (never auto-applied).
// Pure rules live in sales-rules.ts (tested); this file does the model calls and database writes.
import { vendorFetch } from "./http.ts";
import { reviewReply } from "./reply-review.ts";
import { OWNER_ALERT_PHONE } from "./notification-routing.ts";
import { extractFacts } from "./quote-facts.ts";
import { quote as engineQuote, quoteBrief, type Quote, type QuoteFacts } from "./quote-engine.ts";
import { spanishCallRequest } from "./owner-callback.ts";
import { bookingLink, callbackPriority, followupDue, membershipValueCents, openObjections, repeatsPrior, type Objection, type Plan, type SalesRow } from "./sales-rules.ts";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
// deno-lint-ignore no-explicit-any
type DB = any;
type Msg = { sender_type: string; body: string; created_at: string; direction?: string };

export async function modelJson(apiKey: string, model: string, system: string, user: string): Promise<Record<string, unknown> | null> {
  try {
    const r = await vendorFetch(GATEWAY, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    });
    if (!r.ok) { console.error("[sales-desk] gateway", r.status); return null; }
    const raw = (await r.json())?.choices?.[0]?.message?.content ?? "";
    const m = String(raw).match(/\{[\s\S]*\}/);
    return m ? JSON.parse(m[0]) : null;
  } catch (e) {
    console.error("[sales-desk] model", e instanceof Error ? e.message : e);
    return null;
  }
}

async function isTestPhone(db: DB, phone: string | null): Promise<boolean> {
  if (!phone) return false;
  const d = phone.replace(/\D/g, "").slice(-10);
  if (d === OWNER_ALERT_PHONE.replace(/\D/g, "").slice(-10)) return true; // owner's own number is always a test
  const { data } = await db.from("contacts").select("is_test").eq("phone", phone).limit(5);
  return (data ?? []).some((c: { is_test: boolean }) => c.is_test);
}

async function leadSource(db: DB, phone: string | null): Promise<string | null> {
  if (!phone) return null;
  const d = phone.replace(/\D/g, "").slice(-10);
  const { data } = await db.from("leads").select("source, phone").ilike("phone", `%${d.slice(-7)}`).order("created_at", { ascending: true }).limit(5);
  const hit = (data ?? []).find((l: { phone: string }) => (l.phone ?? "").replace(/\D/g, "").slice(-10) === d);
  return hit?.source ?? "sms_inbound";
}

export function transcript(msgs: Msg[], max = 30): string {
  return msgs.slice(-max).map((m) => `${m.sender_type === "customer" ? "CUSTOMER" : "TIDY"} [${m.created_at.slice(0, 16)}]: ${m.body}`).join("\n");
}

const ANALYZE = `You are Tidy Home Concierge's sales analyst. Read a customer conversation (text or web chat) and return JSON describing the sale.
Tidy serves ZIPs 33156, 33183, 33186 only. Services: cleaning, lawn, car. Plans are monthly memberships.
Fields:
- services: array of "cleaning"|"lawn"|"car" the customer wants.
- home_size: short text (e.g. "2,500 sq ft, 5 bed/4 bath") or null.
- zip: 5-digit service ZIP if stated, else null. in_area: true/false/null.
- stage: question|quoted|objection|ready|booked|lost|out_of_area|support (support = existing member issue or complaint).
- intent: high|medium|low. intent_score: 0-100.
- buying_signals: short phrases for real buying signals (asked about availability/start, supplies, payment, cancellation, who comes into the home, how to start, gave address/email). [] if none.
- objection_type: none|price|value|billing_confusion|service_mismatch|trust|timing|other.
- objection_source: "stated" if the customer said it in words, "inferred" if you deduce it, null if none. SILENCE OR NO REPLY IS NEVER AN OBJECTION: never infer price from silence.
- objection_resolved: true if the customer's later messages show the concern was addressed, false if still open, null if none.
- explicit_decline: true ONLY for a clear final no: "not interested", "no thanks", "stop", "found someone else", "please don't contact me". "Too much money", "never mind, that's expensive", "es mucho" after a price is a PRICE objection (stated), NOT a decline: explicit_decline false.
- waitlist_requested: true if out of area and they asked or agreed to hear when Tidy comes to their ZIP. waitlist_consent: true only if they explicitly agreed (said yes or gave an email for it).
- objections: EVERY objection in the conversation, in order: [{"type": one of the objection types, "source": "stated"|"inferred", "resolved": true|false}]. [] if none. Silence is never an objection.
- priorities: up to 4 short phrases for what matters to this customer in their own terms (e.g. "trust: who enters the home", "budget", "has a dog", "interior only", "4 bathrooms"). [] if none.
- callback_requested: true only if the customer explicitly asked for a phone call or to speak with a person.
- unanswered_question: the customer's latest question Tidy has NOT answered yet (short), else null.
- (prices and sizes are NOT yours to decide: the pricing engine computes them separately)
- next_best_action: one short sentence: what Tidy should do next to help this person buy, using only what Tidy actually offers (monthly memberships, $50 founding credit, love-your-first-visit-or-free, 48-hour guarantee). Never suggest a one-time service, a trial, a discount or a phone call.
Return JSON only.`;

export async function analyzeConversation(db: DB, apiKey: string, convId: string, opts: { isTest?: boolean } = {}) {
  const [{ data: conv }, { data: msgs }] = await Promise.all([
    db.from("support_conversations").select("id, channel, customer_phone_e164, customer_name, status").eq("id", convId).maybeSingle(),
    db.from("support_messages").select("sender_type, body, created_at, direction").eq("conversation_id", convId).order("created_at", { ascending: true }).limit(60),
  ]);
  if (!conv || !msgs?.length) return null;
  const out = await modelJson(apiKey, "google/gemini-2.5-flash", ANALYZE, transcript(msgs as Msg[]));
  if (!out) return null;
  const lastCustomer = [...msgs].reverse().find((m: Msg) => m.sender_type === "customer")?.created_at ?? null;
  const lastTidy = [...msgs].reverse().find((m: Msg) => m.sender_type !== "customer")?.created_at ?? null;
  const lang = (msgs as Msg[]).some((m) => m.sender_type === "customer" && /[¿¡ñáéíóú]|\b(hola|gracias|casa|cuánto|quiero)\b/i.test(m.body)) ? "es" : "en";
  const facts = await extractFacts(apiKey, transcript(msgs as Msg[]));
  const q: Quote | null = facts ? engineQuote(facts) : null;
  const services = Array.isArray(out.services) ? (out.services as string[]).filter((s) => ["cleaning", "lawn", "car"].includes(s)) : [];
  // Engine price: the chosen plan total, else the lightest option of each sized service.
  const engineMonthly = q ? (q.monthly_total ?? (q.lines.length ? q.lines.reduce((t, l) => t + l.options[0].monthly, 0) : null)) : null;
  const quote = engineMonthly ? engineMonthly * 100 : null;
  const intentScore = Math.max(0, Math.min(100, Math.round(Number(out.intent_score) || 0)));
  const value = membershipValueCents(quote);
  const row = {
    conversation_id: convId,
    channel: String(conv.channel),
    phone: conv.customer_phone_e164 ?? null,
    customer_name: conv.customer_name ?? null,
    lang,
    services,
    home_size: typeof out.home_size === "string" ? out.home_size.slice(0, 120) : null,
    quote_monthly_cents: quote,
    membership_value_cents: value,
    zip: facts?.zip ?? (typeof out.zip === "string" && /^\d{5}$/.test(out.zip) ? out.zip : null),
    in_area: q?.in_area ?? (typeof out.in_area === "boolean" ? out.in_area : null),
    stage: typeof out.stage === "string" ? out.stage : null,
    intent: typeof out.intent === "string" ? out.intent : null,
    intent_score: intentScore,
    buying_signals: Array.isArray(out.buying_signals) ? (out.buying_signals as string[]).map(String).slice(0, 8) : [],
    objection_type: typeof out.objection_type === "string" ? out.objection_type : null,
    objection_source: out.objection_source === "stated" || out.objection_source === "inferred" ? out.objection_source : null,
    objection_resolved: typeof out.objection_resolved === "boolean" ? out.objection_resolved : null,
    explicit_decline: out.explicit_decline === true,
    waitlist_requested: out.waitlist_requested === true,
    waitlist_consent: out.waitlist_consent === true,
    callback_priority: callbackPriority(intentScore, value),
    objections: Array.isArray(out.objections) ? (out.objections as Objection[]).filter((o) => o && typeof o.type === "string").map((o) => ({ type: o.type, source: o.source === "inferred" ? "inferred" : "stated", resolved: o.resolved === true })).slice(0, 6) : [],
    priorities: Array.isArray(out.priorities) ? (out.priorities as string[]).map(String).slice(0, 4) : [],
    callback_requested: out.callback_requested === true,
    unanswered_question: typeof out.unanswered_question === "string" && out.unanswered_question.trim() ? out.unanswered_question.slice(0, 200) : null,
    plan: q ? { facts, lines: q.lines.map((l) => ({ service: l.service, size: l.size, size_name: l.size_name, estimated: l.size_estimated, cadence: l.cadence })), monthly_total: q.monthly_total, first_month: q.first_month, needs: q.needs, escalate: q.escalate } : null,
    first_inquiry_at: (msgs as Msg[]).find((m) => m.sender_type === "customer")?.created_at ?? null,
    source: await leadSource(db, conv.customer_phone_e164),
    last_customer_at: lastCustomer,
    last_tidy_at: lastTidy,
    analysis: { next_best_action: out.next_best_action ?? null },
    analyzed_at: new Date().toISOString(),
    is_test: opts.isTest === true || conv.customer_name === "TEST QA" || await isTestPhone(db, conv.customer_phone_e164),
    updated_at: new Date().toISOString(),
  };
  const { error } = await db.from("sales_conversations").upsert(row, { onConflict: "conversation_id" });
  if (error) console.error("[sales-desk] upsert", error.message);
  // The owner takes Spanish calls himself: alert him the moment someone asks for one.
  if (lang === "es" && row.callback_requested) {
    const said = (msgs as Msg[]).filter((m) => m.sender_type === "customer").map((m) => m.body);
    const typed = said.join(" ").match(/(?:\+?1[\s.-]?)?\(?([2-9]\d{2})\)?[\s.-]?([2-9]\d{2})[\s.-]?(\d{4})\b/);
    await spanishCallRequest(db, {
      phone: row.phone ?? (typed ? `+1${typed[1]}${typed[2]}${typed[3]}` : null), name: row.customer_name, zip: row.zip, asked: said[said.length - 1] ?? "", facts, channel: row.channel, conversation_id: convId, test: row.is_test,
    }).catch((e) => console.error("[sales-desk] callback", e instanceof Error ? e.message : e));
    // The hourly desk check must not alert him again for the same request.
    await db.from("sales_conversations").update({ alerted_at: new Date().toISOString() }).eq("conversation_id", convId);
  }
  return row;
}

const FOLLOWUP = `You write ONE follow-up text from Tidy Customer Care (Tidy Home Concierge's automated customer care system) to a customer who went quiet. Tidy sounds like an established national brand with genuine warmth: the customer should feel assisted, not pursued.
It must read as a continuation of THIS conversation, never an advertisement: no slogans, no hype openers ("Ready to enjoy...?"). Open by name, plainly (e.g. "Hi Ileana," / "Hola, Ileana.").
Personalize: name their exact service and plan, and speak to their OPEN concerns and PRIORITIES only (resolved concerns never come back). Lead with what answers their concern.
Make the commitment unmistakable: monthly price with "/month" or "al mes", and if the $50 founding credit is mentioned, the first-month total too (e.g. "$279/month, $229 your first month"); $0 today and no card needed to book.
Give one easy next step: book right here by text (reply YES) or their prefilled link if provided. No urgency, no scarcity, no discounts beyond the $50 founding credit, never a date or time, never claim anything is booked.
If they pushed back on price without saying why: no prices at all; ask whether they wanted occasional cleaning or someone to consistently take care of their home.
Never repeat a sentence or pitch Tidy already sent (see PRIOR TIDY MESSAGES). Same language as the customer (Miami Latin Spanish: "grama", "contratar", tú). Under 320 characters.
Second follow-up (72h): a different, softer angle and say this is the last check-in.
Do not add a sign-off (it is added at send time). Return JSON: {"body":"..."}`;

export async function buildFollowup(db: DB, apiKey: string, row: SalesRow & { conversation_id: string }, kind: "24h" | "72h", canon: string) {
  // canon is reassigned below to lead with the pricing engine's verified quote for this customer.
  const { data: msgs } = await db.from("support_messages").select("sender_type, body, created_at").eq("conversation_id", row.conversation_id).order("created_at", { ascending: true }).limit(40);
  const t = transcript((msgs ?? []) as Msg[]);
  const r = row as SalesRow & { objections?: Objection[]; priorities?: string[]; plan?: { facts?: QuoteFacts | null } | null };
  const q = r.plan?.facts ? engineQuote(r.plan.facts) : null;
  if (q && (q.escalate.length || !q.lines.length)) return null;            // nothing verified to follow up with
  const linkPlan: Plan | null = q ? {
    services: q.lines.map((l) => l.service),
    cleaning_size: q.lines.find((l) => l.service === "cleaning")?.size ?? null,
    bathrooms: r.plan?.facts?.bathrooms ?? null,
    cleaning_cadence: q.lines.find((l) => l.service === "cleaning")?.cadence ?? null,
    lawn_size: q.lines.find((l) => l.service === "lawn")?.size ?? null,
    lawn_cadence: q.lines.find((l) => l.service === "lawn")?.cadence ?? null,
    car_size: q.lines.find((l) => l.service === "car")?.size ?? null,
  } : null;
  const link = bookingLink(row.zip, linkPlan);
  canon = q ? `${quoteBrief(q)}\n\n${canon}` : canon;
  const priors = ((msgs ?? []) as Msg[]).filter((m) => m.sender_type !== "customer").map((m) => m.body);
  const facts = JSON.stringify({ kind, name: row.customer_name, services: row.services, home_size: row.home_size, quote_monthly_cents: row.quote_monthly_cents, verified_quote: q ? quoteBrief(q) : null, zip: row.zip, open_concerns: openObjections(r.objections), priorities: r.priorities ?? [], signals: row.buying_signals, prefilled_link: link, lang: row.lang });
  let draft = "";
  for (let attempt = 0; attempt < 2 && !draft; attempt++) {
    const out = await modelJson(apiKey, "google/gemini-2.5-pro", `${FOLLOWUP}\n\nCANON PRICES:\n${canon}`, `FACTS: ${facts}\n\nPRIOR TIDY MESSAGES:\n${priors.slice(-6).join("\n---\n")}\n\nCONVERSATION:\n${t}`);
    const b = typeof out?.body === "string" ? out.body.trim() : "";
    if (b && !repeatsPrior(b, priors)) draft = b;
  }
  if (!draft) return null;
  const history = ((msgs ?? []) as Msg[]).map((m) => ({ role: m.sender_type === "customer" ? "user" as const : "assistant" as const, content: m.body }));
  const allowedAmounts = q?.allowed_amounts;
  let review = await reviewReply({ apiKey, history, draft, channel: "sms", canon, allowedAmounts });
  if (review.blocked) {
    // One retry with the exact problems named, so a fixable word never costs the customer their follow-up.
    const out = await modelJson(apiKey, "google/gemini-2.5-pro", `${FOLLOWUP}\n\nCANON PRICES:\n${canon}`, `FIX THESE PROBLEMS IN THE DRAFT: ${review.issues.join("; ")}\nDRAFT: ${review.reply}\n\nFACTS: ${facts}\n\nCONVERSATION:\n${t}`);
    const b = typeof out?.body === "string" ? out.body.trim() : "";
    if (b) review = await reviewReply({ apiKey, history, draft: b, channel: "sms", canon, allowedAmounts });
  }
  if (repeatsPrior(review.reply, priors)) return { body: review.reply, review: { ...review, blocked: true, issues: [...review.issues, "repeats an earlier Tidy message"] } };
  return { body: review.reply, review };
}

const SCORE = `You are Tidy's sales manager reviewing a finished customer conversation. Score Tidy's side 1-5 on:
accuracy (facts and prices right), personalization (used their details), objection_resolution (diagnosed and addressed the real concern; 5 if none arose and nothing was missed),
value_communication (explained what they get in terms of their concern), closing_attempt (naturally moved toward booking when appropriate), next_action (the customer knows exactly what to do next).
Also: missed_opportunity (one sentence, or null) and recommendation (one sentence: what Tidy should say differently next time, or null). Return JSON:
{"accuracy":n,"personalization":n,"objection_resolution":n,"value_communication":n,"closing_attempt":n,"next_action":n,"missed_opportunity":"...","recommendation":"..."}`;

export async function scoreConversation(db: DB, apiKey: string, convId: string, canon: string) {
  const { data: msgs } = await db.from("support_messages").select("sender_type, body, created_at").eq("conversation_id", convId).order("created_at", { ascending: true }).limit(60);
  if (!msgs?.length) return null;
  const out = await modelJson(apiKey, "google/gemini-2.5-flash", `${SCORE}\n\nCANON PRICES:\n${canon}`, transcript(msgs as Msg[]));
  if (!out) return null;
  const keys = ["accuracy", "personalization", "objection_resolution", "value_communication", "closing_attempt", "next_action"];
  const quality: Record<string, number> = {};
  for (const k of keys) quality[k] = Math.max(1, Math.min(5, Math.round(Number(out[k]) || 1)));
  quality.overall = Math.round((keys.reduce((s, k) => s + quality[k], 0) / keys.length) * 10) / 10;
  await db.from("sales_conversations").update({
    quality, quality_scored_at: new Date().toISOString(),
    missed_opportunity: typeof out.missed_opportunity === "string" ? out.missed_opportunity.slice(0, 300) : null,
    recommendation: typeof out.recommendation === "string" ? out.recommendation.slice(0, 300) : null,
  }).eq("conversation_id", convId);
  return quality;
}

const LEARN = `You are Tidy's head of sales. Compare conversations that ended in a booking with ones that did not.
Identify which messages, benefits and closing approaches correlate with bookings, and which patterns lose people.
Return JSON: {"findings":["..."],"recommendations":[{"change":"exact wording or behaviour to change","why":"evidence from these conversations","example_before":"...","example_after":"..."}]}
At most 5 recommendations. These are proposals for the owner's approval; never assume they are applied. If there is too little data, say so in findings and return fewer recommendations.`;

export async function weeklyLearning(db: DB, apiKey: string, weekStart: string) {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const { data: rows } = await db.from("sales_conversations").select("conversation_id, booked, stage, objection_type, quality, services").eq("is_test", false).gte("created_at", since).limit(80);
  if (!rows?.length) return null;
  const parts: string[] = [];
  for (const r of rows.slice(0, 40)) {
    const { data: msgs } = await db.from("support_messages").select("sender_type, body, created_at").eq("conversation_id", r.conversation_id).order("created_at", { ascending: true }).limit(20);
    parts.push(`=== ${r.booked ? "BOOKED" : "NOT BOOKED"} (stage ${r.stage}, objection ${r.objection_type}) ===\n${transcript((msgs ?? []) as Msg[], 20)}`);
  }
  const out = await modelJson(apiKey, "google/gemini-2.5-pro", LEARN, parts.join("\n\n").slice(0, 60000));
  const booked = rows.filter((r: { booked: boolean }) => r.booked).length;
  const summary = { conversations: rows.length, booked, findings: out?.findings ?? [] };
  await db.from("sales_learning").upsert({ week_start: weekStart, summary, recommendations: out?.recommendations ?? [], status: "pending" }, { onConflict: "week_start" });
  return { summary, recommendations: out?.recommendations ?? [] };
}

export { followupDue };
