// Tidy Sales desk (owner ask, Dec 24 2026): an intelligent sales department on top of the support assistant.
// - analyzeConversation: after every reply, records what the customer wants, their quote and value, intent,
//   buying signals and the objection (stated vs inferred; silence is never an objection), out-of-area demand.
// - buildFollowup: personalized 24h / 72h follow-ups for quiet quotes (reviewed before send; off until approved).
// - scoreConversation: nightly quality score on six criteria with the missed opportunity and a fix.
// - weeklyLearning: booked vs not-booked comparison -> recommendations for the owner's approval (never auto-applied).
// Pure rules live in sales-rules.ts (tested); this file does the model calls and database writes.
import { vendorFetch } from "./http.ts";
import { reviewReply } from "./reply-review.ts";
import { callbackPriority, followupDue, membershipValueCents, type SalesRow } from "./sales-rules.ts";

const GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
// deno-lint-ignore no-explicit-any
type DB = any;
type Msg = { sender_type: string; body: string; created_at: string; direction?: string };

async function modelJson(apiKey: string, model: string, system: string, user: string): Promise<Record<string, unknown> | null> {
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
  if (d === "3052404465") return true; // owner's test number (reservation-submit test rule)
  const { data } = await db.from("contacts").select("is_test").eq("phone", phone).limit(5);
  return (data ?? []).some((c: { is_test: boolean }) => c.is_test);
}

export function transcript(msgs: Msg[], max = 30): string {
  return msgs.slice(-max).map((m) => `${m.sender_type === "customer" ? "CUSTOMER" : "TIDY"} [${m.created_at.slice(0, 16)}]: ${m.body}`).join("\n");
}

const ANALYZE = `You are Tidy Home Concierge's sales analyst. Read a customer conversation (text or web chat) and return JSON describing the sale.
Tidy serves ZIPs 33156, 33183, 33186 only. Services: cleaning, lawn, car. Plans are monthly memberships.
Fields:
- services: array of "cleaning"|"lawn"|"car" the customer wants.
- home_size: short text (e.g. "2,500 sq ft, 5 bed/4 bath") or null.
- quote_monthly_cents: the monthly price Tidy quoted for the plan they seem most interested in (integer cents) or null.
- zip: 5-digit service ZIP if stated, else null. in_area: true/false/null.
- stage: question|quoted|objection|ready|booked|lost|out_of_area|support (support = existing member issue or complaint).
- intent: high|medium|low. intent_score: 0-100.
- buying_signals: short phrases for real buying signals (asked about availability/start, supplies, payment, cancellation, who comes into the home, how to start, gave address/email). [] if none.
- objection_type: none|price|value|billing_confusion|service_mismatch|trust|timing|other.
- objection_source: "stated" if the customer said it in words, "inferred" if you deduce it, null if none. SILENCE OR NO REPLY IS NEVER AN OBJECTION: never infer price from silence.
- objection_resolved: true if the customer's later messages show the concern was addressed, false if still open, null if none.
- explicit_decline: true ONLY for a clear final no: "not interested", "no thanks", "stop", "found someone else", "please don't contact me". "Too much money", "never mind, that's expensive", "es mucho" after a price is a PRICE objection (stated), NOT a decline: explicit_decline false.
- waitlist_requested: true if out of area and they asked or agreed to hear when Tidy comes to their ZIP. waitlist_consent: true only if they explicitly agreed (said yes or gave an email for it).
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
  const services = Array.isArray(out.services) ? (out.services as string[]).filter((s) => ["cleaning", "lawn", "car"].includes(s)) : [];
  const quote = Number.isFinite(Number(out.quote_monthly_cents)) && Number(out.quote_monthly_cents) > 0 ? Math.round(Number(out.quote_monthly_cents)) : null;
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
    zip: typeof out.zip === "string" && /^\d{5}$/.test(out.zip) ? out.zip : null,
    in_area: typeof out.in_area === "boolean" ? out.in_area : null,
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
    last_customer_at: lastCustomer,
    last_tidy_at: lastTidy,
    analysis: { next_best_action: out.next_best_action ?? null },
    analyzed_at: new Date().toISOString(),
    is_test: opts.isTest === true || conv.customer_name === "TEST QA" || await isTestPhone(db, conv.customer_phone_e164),
    updated_at: new Date().toISOString(),
  };
  const { error } = await db.from("sales_conversations").upsert(row, { onConflict: "conversation_id" });
  if (error) console.error("[sales-desk] upsert", error.message);
  return row;
}

const FOLLOWUP = `You write ONE follow-up text from Tidy Customer Care (Tidy Home Concierge's automated customer care system) to a customer who went quiet after talking with Tidy.
Make it personal: name their exact service, home/lawn size and the plan they were quoted, and speak to THEIR concern (if they had one). Lead with the value that answers that concern, not with the price.
Rules: under 300 characters; friendly, upbeat, confident, clearly Tidy's automated customer care (never a person, no emoji); same language as the customer (Miami Latin Spanish: "grama", "contratar", tú).
Give one clear, easy next step (reply YES to set it up, or answer one short question). No pressure, no fake urgency, no discounts beyond the $50 founding credit, never promise a date or time.
Every plan price must have "/month" or "al mes" right after it. If they pushed back on price without saying why, do not repeat prices; ask what would make it work.
Second follow-up (72h): a different angle from the first, softer, and say this is the last check-in.
Do not add a sign-off (it is added at send time). Return JSON: {"body":"..."}`;

export async function buildFollowup(db: DB, apiKey: string, row: SalesRow & { conversation_id: string }, kind: "24h" | "72h", canon: string) {
  const { data: msgs } = await db.from("support_messages").select("sender_type, body, created_at").eq("conversation_id", row.conversation_id).order("created_at", { ascending: true }).limit(40);
  const t = transcript((msgs ?? []) as Msg[]);
  const facts = JSON.stringify({ kind, name: row.customer_name, services: row.services, home_size: row.home_size, quote_monthly_cents: row.quote_monthly_cents, zip: row.zip, objection: row.objection_type, objection_source: row.objection_source, signals: row.buying_signals, lang: row.lang });
  const out = await modelJson(apiKey, "google/gemini-2.5-pro", `${FOLLOWUP}\n\nCANON PRICES:\n${canon}`, `FACTS: ${facts}\n\nCONVERSATION:\n${t}`);
  const draft = typeof out?.body === "string" ? out.body.trim() : "";
  if (!draft) return null;
  const history = ((msgs ?? []) as Msg[]).map((m) => ({ role: m.sender_type === "customer" ? "user" as const : "assistant" as const, content: m.body }));
  const review = await reviewReply({ apiKey, history, draft, channel: "sms", canon });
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
  const out = await modelJson(apiKey, "google/gemini-2.5-pro", `${SCORE}\n\nCANON PRICES:\n${canon}`, transcript(msgs as Msg[]));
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
