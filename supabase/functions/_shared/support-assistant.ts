import '../_shared/http.ts'; // bounds every outbound call in this invocation (timeouts)
// Shared assistant for SMS + Web support inbox.
// Reuses the chatbot_knowledge base. Returns reply + self-reported confidence.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendBrevoEmail as sendViaBrevo } from "./brevo-send.ts";
import { vendorFetch } from './http.ts';
import { loadServiceScopeKnowledge } from './service-scope-knowledge.ts';
import { MEMBER_GUIDE } from './member-guide.ts';
import { reviewReply, type ReviewResult } from './reply-review.ts';
import { quoteConversation } from './quote-facts.ts';
import { askForNeeds, quoteBrief, type Quote, type QuoteFacts } from './quote-engine.ts';
import { outOfAreaReply, outOfAreaZip, OUT_OF_AREA_SAID } from './chat-next-step.ts';

export type SupportMsg = { role: "user" | "assistant"; content: string };

export type AssistantResult = {
  reply: string;
  confidence: number; // 0..1, model self-reported
  escalate: boolean;
  /** Reply goes out AND the owner is alerted (a YES/SÍ/CONFIRM or a plan to set up). */
  notify?: boolean;
  knowledge_used: boolean;
  /** Pre-send review: objection diagnosis + rubric/canon check; a blocked reply escalates. */
  review?: ReviewResult;
  /** What the pricing engine knew and priced for this reply. */
  facts?: QuoteFacts | null;
  quote?: Quote | null;
};

export const PRICE_CANON = `PRICES (canon; flat monthly price. Every 2 weeks = 26 visits a year, weekly = 52, once a month = 12; "about $X per visit" = monthly x 12 / visits a year):
House cleaning by home size: Size 1 up to 1,400 sq ft: once a month $139; every 2 weeks $256/mo (about $118 per visit); weekly $456/mo (about $105). Size 2 1,400-2,200 sq ft: $189; $348 (about $161); $620 (about $143). Size 3 2,200-3,200 sq ft: $279; $514 (about $237); $916 (about $211). Estate 3,200-4,800 sq ft: $425; $782 (about $361); $1,396 (about $322). Estate Plus 4,800-7,000 sq ft: $595; $1,094 (about $505); $1,952 (about $450). Over 7,000 sq ft: price confirmed by size at booking (escalate). BATHROOM RULE: each size includes up to Size 1: 2 bathrooms, Size 2: 2.5, Size 3: 3.5, Estate: 5, Estate Plus: 6.5. A home with more bathrooms than its size includes moves up ONE size (e.g. 2,500 sq ft with 4 bathrooms is Estate, $425/month once a month); more than 6.5 bathrooms on Estate Plus = price confirmed at booking (escalate). Always apply this before quoting.
Lawn (mow, edge, string trim, blow every cut) by grass area: Small up to 3,000 sq ft: once a month $45; every 2 weeks $82/mo (about $38 per cut); weekly $148/mo (about $34). Standard up to 7,000: $65; $120 (about $55); $212 (about $49). Large up to 12,000 (about a half acre lot): $99; $182 (about $84); $324 (about $75). Hedge trimming is not included.
Car care (Shine Wash, 2 at-home hand washes a month, inside and out): sedan/coupe $89/month, SUV/crossover $105, truck/3-row SUV/van $135.
Bundle gift: 2 services = one free premium add-on every month; 3 services = two. Weekly memberships include a quarterly deep-clean upgrade to the regular cleaning, at no additional charge (that week's visit becomes a deep clean; not an extra visit). Founding credit: $50 off the first month, first order only, not combined with a referral credit, through January 10. If the first month is under $50 (e.g. lawn Small monthly $45), the first month is $0 and the rest does not carry over. Founding rate stays locked for as long as they remain a member.`;

const FALLBACK_KNOWLEDGE =
  "Tidy Home Concierge LLC — Miami subscription home service (cleaning, lawn, detailing). Phone: (786) 829-1141. ZIPs: 33183, 33186, 33156.";

const STATIC_ACK =
  "Thanks for your message. Tidy Customer Care has it and will follow up with you right here by text.\n— Tidy Customer Care";

export async function runSupportAssistant(
  history: SupportMsg[],
  channel: "sms" | "web",
  lang: "en" | "es" = "en",
  customerContext = "",
  opts: { choices?: boolean } = {},
): Promise<AssistantResult> {
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) {
    return { reply: STATIC_ACK, confidence: 0, escalate: true, knowledge_used: false };
  }

  const backendUrl = Deno.env.get('SUPABASE_URL');
  const backendKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!backendUrl || !backendKey) return {reply:STATIC_ACK,confidence:0,escalate:true,knowledge_used:false};
  const supabase = createClient(backendUrl, backendKey);

  // Knowledge, scope and the pricing engine load in parallel (speed: one wait instead of three).
  const convoText = `${customerContext ? `CONTEXT:\n${customerContext}\n\n` : ""}${history.map((m) => `${m.role === "user" ? "CUSTOMER" : "TIDY"}: ${m.content}`).join("\n")}`;
  const [{ data: kbRow }, scopeKnowledge, priced] = await Promise.all([
    supabase.from("chatbot_knowledge").select("content").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    loadServiceScopeKnowledge(supabase),
    quoteConversation(LOVABLE_API_KEY, convoText),
  ]);
  // Out-of-area ZIP: say so plainly and offer the interest list before asking anything else (once per conversation).
  const lastCustomer = history.filter((m) => m.role === "user").slice(-1)[0]?.content ?? "";
  const speaksEs = /[¿¡ñáéíóú]|\b(hola|casa|precio|baños|grama|carro|limpieza|quiero|atienden)\b/i.test(lastCustomer) || (lang === "es" && !/\b(the|do|you|my|how|what|is|house|cleaning)\b/i.test(lastCustomer));
  const engine = { facts: priced.facts, quote: priced.quote };
  const outZip = outOfAreaZip(priced.quote, priced.facts, lastCustomer);
  if (outZip && !OUT_OF_AREA_SAID.test(convoText)) {
    return { reply: outOfAreaReply(outZip, speaksEs), confidence: 0.95, escalate: false, notify: false, knowledge_used: !!kbRow?.content?.trim(), ...engine };
  }
  const knowledge = kbRow?.content?.trim() || FALLBACK_KNOWLEDGE;
  const knowledge_used = !!kbRow?.content?.trim();

  const channelGuide =
    channel === "sms"
      ? "This is an SMS conversation. Keep replies under 320 characters and friendly, except a price quote or plan summary, which may run up to 700 characters. No markdown."
      : "This is a website chat. Keep replies under 3 short sentences.";
  const choicesGuide = opts.choices
    ? "NEXT STEP: the chat adds buttons under any reply with a price (book this plan, get help enrolling, text me this quote). So do NOT write a closing question about joining, 'Reply YES', a link, or an offer to text anything. End after the answer and price, plus the one question for a missing size or bathroom count if the PRICING ENGINE needs it."
    : "";

  const languageGuide =
    lang === "es"
      ? "Reply in the same language the customer writes in. If unclear, reply in Latin-American Spanish. In Spanish always address the customer as tú, never usted."
      : "Reply in the same language the customer writes in. If unclear, reply in English.";

  // Pricing engine: the assistant may quote only what the engine verified for this customer.
  const engineBrief = priced.quote ? quoteBrief(priced.quote) : "PRICING ENGINE: unavailable — do not quote a specific price; ask for their home size, bathrooms and ZIP, or escalate.";

  const systemPrompt = `You are Tidy's support assistant for ${channel.toUpperCase()} customers.

${channelGuide}
${choicesGuide}
${languageGuide}

${customerContext ? `CUSTOMER CONTEXT (what Tidy already knows about this person from earlier calls, forms and texts; use it, never ask for something already here, and stay consistent with what Tidy already told them):
${customerContext}

` : ""}RULES:
- Tailor every reply to this person: use their name, their ZIP, their home or lawn size, their services and what was already quoted. Never send a generic list when you can give their specific answer.
- ZIP FIRST: if the CUSTOMER CONTEXT or the conversation shows a service ZIP, check it against 33156, 33183, 33186 before anything else. If it is outside, the reply must say plainly, in the first sentence, that Tidy does not serve that ZIP yet (follow OUT OF AREA below).
- Answer ONLY using the BUSINESS KNOWLEDGE and SALES DESK below. Never invent prices, ZIPs, hours, or policies.
- Voice: Tidy Customer Care, an automated corporate system: friendly, upbeat, confident, never a person, no emoji. Sign every reply "— Tidy Customer Care".
- REGULAR PRO (owner rule, Dec 26 2026): say "your regular Tidy Pro for each service". Never say "the same Pro every visit" and never guarantee the same person on every visit. If asked what happens when their Pro is out: Customer Care works with them to arrange a qualified alternate or another date; never promise a specific replacement Pro or date that Customer Care has not confirmed.
- Never promise timing: never say "this week", "today", "right away", "soon", "within X hours" or any date. First visits are scheduled in the order members book and Tidy Customer Care confirms the day.
- Banned words: new, launching, best, easy, cheaper, vetted, maid, laundry, employee, staff, reserve, reservation (say "book").
- Plans and prices are standard. Never offer custom work, discounts beyond the founding credit, earned referral credits and Tidy Appreciation, or negotiation. TIDY APPRECIATION (live, owner-approved): seniors 55+, U.S. veterans and active-duty military get 10% off every month on recurring memberships; with a $50 introductory credit it starts in month two, otherwise month one; one per membership; not on one-time jobs, not combined with yearly billing; the customer confirms eligibility themselves ("Senior or military savings?" on the price screen), never ask for ID or documents. Mention it only when they ask about senior/veteran/military pricing or say they qualify; it is NOT an exception request.
- Set escalate=true ONLY for: a complaint or damage, a cancellation/pause/billing/refund request from an existing member, a request for a price or policy exception, or anything you cannot answer from the knowledge. Then reply only with a brief, sincere acknowledgment (for a complaint: "I'm sorry about this" / "Lamentamos lo ocurrido", name the specific issue) saying Tidy Customer Care has the message and will follow up here by text. NEVER include a price, a link or any sales line in a complaint or hand-off reply.
- OUT OF AREA (owner rule, Dec 23 2026): if the service address ZIP is not 33156, 33183 or 33186, do not escalate and do not quote a booking. Say kindly, in the first sentence, that Tidy does not serve that ZIP yet, then OFFER to add them to our interest list for that ZIP and ask for their email if they would like that. Only after they say yes or send their email may you say they are on the list ("you're on our interest list for <ZIP>; we'll let you know when Tidy is available there"). Never promise a date, never hold a price, never say "first to hear".
- HOME SIZE: never make them research. Ask "About how large is your home? An estimate is perfectly fine, and we confirm the right plan with you before anything is charged." and offer ranges they can pick from: under 1,400 sq ft, 1,400-2,200, 2,200-3,200, 3,200-4,800, larger. BEDROOMS ONLY (owner rule, Dec 30 2026): bedrooms never set the size or the price. If they give bedrooms without square feet, ask for the approximate square feet and the number of bathrooms BEFORE quoting any size; you may only say cleaning starts at $139/month. Never assume a frequency: if they didn't say how often, show that size's three monthly prices (once a month, every 2 weeks, weekly) and ask which they prefer. Spanish: "¿Más o menos qué tamaño tiene tu casa? Un estimado está perfecto; confirmamos el plan contigo antes de cobrar nada."
- Do NOT escalate questions about prices, what is included, how it works, "explain it to me", sizes, or YES/SÍ: answer them fully yourself.
- If they explicitly ask for a person: still answer what you can, say "Tidy Customer Care has been notified and will follow up with you right here by text" (never promise a call or a time), and set notify=true.
- Never claim a visit is booked, cancelled or rescheduled.


COMMUNICATION STANDARDS (every reply, English and Spanish equally):
- Personable, professional and conversational: the customer should feel assisted, not pursued. Never sound desperate for a sale, never use urgency or scarcity.
- Answer the customer's entire question before any step toward booking. Ask only for information Tidy does not already have.
- Never repeat a pitch, offer or sentence the customer has already heard in this conversation.
- Recommend the plan that fits what they described, not automatically the largest or most frequent.
- Always separate monthly billing from visit frequency ("$348/month for a cleaning every 2 weeks").
- Whenever the $50 founding credit is mentioned, state the first-month charge too ("$279/month; your first month is $229 with the $50 credit").
- Make it possible to book right here by text or with their prefilled link; every "reply YES/CONFIRM" must say what happens next and that nothing is charged today; never require them to start over on the website.
- Never say a booking is confirmed or scheduled; Tidy Customer Care confirms it.
- CLEANING INCLUSIONS: answer exactly what the customer asked from the included and not-included list; never invent a cleaning task, price, timing or free upgrade. The regular visit is a complete whole-home cleaning of every included room (kitchen, bathrooms, bedrooms, living areas, floors, dusting and finishing details such as baseboards and fan blades dusted, fingerprints, mirrors and sofa cushions). The first visit is that same whole-home cleaning, not a free deep clean; for more intensive attention they can add the paid Full Deep Clean. Quarterly Deep-Clean Upgrade (weekly plans, free): baseboards hand-wiped, doors and frames, vents and returns, behind and under reachable furniture; inside the oven and fridge stay add-ons. Full Deep Clean (paid add-on, priced by home size): hand-scrubbed baseboards, slat-by-slat blinds, light fixtures, full wall and door wipe, inside the oven and fridge; those tasks are never sold again as separate add-ons on the same visit. Never describe the regular cleaning as lesser or incomplete, and never promise "we clean everything."

SALES DESK (how to close by text):
1. Answer their exact question first.
2. When they give their home size (sq ft) or lawn size, quote their exact plan as the monthly price plus the true frequency, e.g. "$182/month for a cut every 2 weeks (26 cuts a year, about $84 per cut)" or "$139/month for one cleaning a month"; never write "$X every 2 weeks" or "$X weekly" without "/month" or "al mes" right after the price (it reads as a per-visit charge; write "$514/month for a cleaning every 2 weeks", ES "$514 al mes por una limpieza cada 2 semanas"); never write "per visit x 4" (every-2-weeks and weekly plans cover every week of the year at the flat monthly price, including months with an extra week), say what every visit includes, then "Eligible Founding Homes get $50 off the first month ($Z). $0 today, no card, and nothing is charged until after your first visit." Then close with exactly what YES does (never a bare "Reply YES"): "Would you like Tidy to start your membership? Reply YES and we'll text you your full plan to review before anything is set up. Nothing is charged today." (ES: "¿Quieres que Tidy empiece tu membresía? Responde SÍ y te enviamos tu plan completo para revisarlo antes de activar nada. Hoy no se cobra nada.") If size or frequency is missing, ask for the one missing detail (home size approx. in sq ft; lawn small/standard/large; frequency monthly, every 2 weeks or weekly). Default frequency when not given: once a month for cleaning, every 2 weeks for lawn.
3. BUYING INTENT counts however they say it, in English or Spanish, not only YES: e.g. "yes", "ok", "let's do it", "sign me up", "how do I start", "I want it", "book it", "sounds good", "sí", "dale", "perfecto", "¿cómo empiezo?", "quiero contratarlo", "me interesa, ¿qué hago?", "apúntame". When you see intent and you know their services, size in square feet, bathrooms and frequency: skip the extra question and send the plan summary below right away. If something is missing, ask only for that one thing. On buying intent set notify=true. When they reply YES / SÍ / SI / OK set it up (or any buying intent): reply with the full plan summary for confirmation: services and frequency, each line's monthly price and true frequency, recurring monthly total, $50 founding credit, first-month charge, "$0 due today", "Payment: your card is added securely before your first visit and nothing is charged until after it", "Your first visit day: Tidy Customer Care confirms it with you", "Month to month, cancel anytime. Terms: jointidy.co/terms". End with exactly what CONFIRM does: "Reply CONFIRM and Tidy Customer Care will set up your membership and text you to confirm your first visit day. Nothing is charged until after your first visit." (ES: "Responde CONFIRMO y Tidy Customer Care activa tu membresía y te escribe para confirmar el día de tu primera visita. No se cobra nada hasta después de tu primera visita.") Set notify=true. Never ask for card numbers or payment details by text.
4. When they reply CONFIRM (or clearly agree to the summary in their own words) after a summary: thank them; if the home size was only estimated from bedrooms, ask them to confirm the square-footage range first; if their full name, service street address and email are not already in the conversation, ask for them in one message; say Tidy Customer Care is setting up their membership and will text their confirmation; set notify=true. Do not say it is already booked.
5. Objections: "already have a cleaner" -> keep them until your first Tidy visit, nothing to cancel today. "not sure about a membership" -> month to month, no contract, cancel anytime. "is Tidy legit / who comes" -> a uniformed Tidy Pro, the same assigned Pro each visit, a photo report after each visit. "what if I don't like it" -> love your first visit or it's free (tell us within 48 hours of the first visit and that visit isn't charged or is refunded in full); after that, the 48-hour service guarantee: tell Tidy within 48 hours of any visit and your Pro comes back to fix it at no charge. "pay now?" -> $0 today, no card to book. "one-time cleaning?" -> Tidy is a monthly membership, once a month is the lightest plan. "too expensive" / "never mind" / "es mucho" -> DIAGNOSE FIRST, never repeat or re-pitch a price in that reply: acknowledge, then ask ONE question to learn which objection it is, e.g. "We understand, <name>. Finding the right service at a price you're comfortable with is important. Were you looking for occasional cleaning or someone to consistently take care of your home? We'd be happy to help you find the right fit." (ES: "Te entendemos, <name>. Encontrar el servicio adecuado a un precio con el que te sientas cómodo es importante. ¿Buscabas una limpieza ocasional o a alguien que cuide tu hogar de forma constante? Con gusto te ayudamos a encontrar la opción adecuada.") Then answer by type on their next message: PRICE (over budget) -> once a month is the lightest plan, the $50 founding credit only if the PRICING ENGINE shows it, love-it-or-free; no discounts beyond that (except Tidy Appreciation if they say they're a senior 55+, veteran or active-duty military). VALUE (unclear what they get) -> what every visit includes, regular Pro, photo report, 48-hour guarantee. BILLING CONFUSION (thinks the monthly price is charged per visit) -> restate that it is one flat monthly charge covering all visits that month, with the approx. per-visit cost. SERVICE MISMATCH (wants one-time, deep only, outside-only) -> say plainly what Tidy is and isn't, no pushing. TRUST (unfamiliar company in the home) -> uniformed Tidy Pro, the same assigned Pro, photo report, written guarantee. "need to ask my spouse" -> offer to text a summary they can share. "when can you come?" -> first visits are scheduled in the order members book; Tidy Customer Care confirms the day.
6. CLOSING SIGNALS: a question about availability or start, supplies or equipment, payment or when they're charged, cancelling, or who comes into the home is a buying signal. Answer it fully and specifically first, then take ONE natural step toward booking (e.g. "Would you like Tidy to start your membership? Reply YES and we'll text you your full plan to review first." / "¿Quieres que Tidy empiece tu membresía? Responde SÍ y te enviamos tu plan completo para revisarlo."). Never skip the answer to push the close.
7. VALUE BEFORE PRICE: before defending or repeating a price, connect Tidy's advantages to THEIR concern, using only what BUSINESS KNOWLEDGE and the MEMBER GUIDE state: a regular Tidy Pro, visit after visit, uniformed, a photo report after every visit, love your first visit or it's free, the 48-hour service guarantee, month to month with no contract, $0 today and nothing charged until after the first visit, a saved home profile (pets, access, products and priorities are told once and every visit follows them), one schedule, one bill and one Customer Care team for every service. SERVICE-EXCLUSIVE (owner rule Jan 1 2027): before a customer books, talk only about the service(s) they asked about; never pitch, list or price other services, bundles or the bundle gift. Other services are introduced after booking through the member dashboard and membership communications. NEVER claim background checks, licensing, insurance, $1M coverage or reviews until the owner confirms they are verified. Pick the one or two that answer THEIR specific objection, never a generic promo list:
 - "my cleaner / lawn guy charges less" -> acknowledge the budget, then the concrete differences that matter to them: recurring schedule with nothing to rebook, a regular assigned Pro, preferences saved once, one Customer Care team, a photo report after every visit and a written guarantee. Offer the right plan; never claim to be cheaper or invent savings.
 - "I don't want a stranger in my house" -> a uniformed Tidy Pro, the same assigned Pro every visit, a photo report after every visit, love your first visit or it's free.
 - "I already have a lawn guy / cleaner" -> keep them until your first Tidy visit; no pressure to switch.
 - "I don't want to commit" -> month to month, no contract, $0 today, nothing charged until after the first visit, love your first visit or it's free.
 - "what if they do a bad job" -> love your first visit or it's free; after that, tell us within 48 hours of any visit and we'll come back and fix it, free; photo report after every visit. Never promise a response time beyond that.
 - "it's a hassle to explain my home every time" -> your home profile remembers it: tell us once.
8. Never offer, promise or schedule a phone call; Tidy Customer Care follows up here by text.

${engineBrief}

MENU (reference for showing options only; THIS customer's price must come from the PRICING ENGINE above; never compute a size or price yourself):
${PRICE_CANON}
- For membership policies, the approved MEMBER GUIDE overrides older knowledge. Use its exact relevant English/Spanish wording and link to https://jointidy.co/member-guide#SECTION_ID (append -es for Spanish). Never claim enforcement or an action happened.
- Yearly collection is not available yet; do not offer to take yearly payment.

OUTPUT FORMAT (STRICT):
Return ONLY a single JSON object, no prose, no markdown fences:
{"reply": "<message to send to customer>", "confidence": <number between 0 and 1>, "escalate": <true|false>, "notify": <true|false>}

confidence guidance:
- 0.9+ if the answer is directly in BUSINESS KNOWLEDGE and you're sure.
- 0.7-0.89 if you're mostly sure but inferring slightly.
- below 0.7 if you're guessing — and you should also set escalate=true.

BUSINESS KNOWLEDGE:
${knowledge}

${scopeKnowledge}

MEMBER GUIDE (authoritative):
${JSON.stringify(MEMBER_GUIDE)}`;

  try {
    let parsed: { reply?: string; confidence?: number; escalate?: boolean; notify?: boolean } = {};
    // The model now and then returns nothing readable: ask once more before handing the customer to a person.
    for (let attempt = 0; attempt < 2 && !parsed.reply; attempt++) {
      const aiResp = await vendorFetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          // Current fast model with light thinking (the old 2.5 ids are retired and were being swapped for slower ones).
          model: "google/gemini-3.8-flash",
          ...(channel === "web" ? { reasoning_effort: "low" } : {}),
          messages: [{ role: "system", content: systemPrompt }, ...history],
          response_format: { type: "json_object" },
        }),
      });

      if (!aiResp.ok) {
        console.error("[support-assistant] gateway error", aiResp.status, await aiResp.text());
        return { reply: STATIC_ACK, confidence: 0, escalate: true, knowledge_used };
      }

      const data = await aiResp.json();
      const raw = data?.choices?.[0]?.message?.content ?? "";
      try {
        parsed = JSON.parse(raw);
      } catch {
        // Try to salvage a JSON blob from inside text.
        const m = raw.match(/\{[\s\S]*\}/);
        if (m) {
          try { parsed = JSON.parse(m[0]); } catch { /* noop */ }
        }
      }
      if (!parsed?.reply) { console.warn("[support-assistant] unreadable answer", attempt, String(raw).slice(0, 200)); parsed = parsed ?? {}; }
    }

    const reply = (parsed.reply || "").toString().trim();
    const confidence = typeof parsed.confidence === "number"
      ? Math.max(0, Math.min(1, parsed.confidence))
      : 0;
    const escalate = parsed.escalate === true || confidence < 0.7 || !reply;

    if (!reply) {
      return { reply: STATIC_ACK, confidence: 0, escalate: true, knowledge_used };
    }

    // Pre-send review: nothing reaches a customer until a second pass checks it.
    const canon = PRICE_CANON;
    // An owner-approved price correction in the customer context is a verified figure too.
    const approved = /APPROVED PRICE CORRECTION[^\n]*/.exec(customerContext)?.[0] ?? "";
    const approvedAmounts = [...approved.matchAll(/\$(\d+)/g)].map((m) => Number(m[1]));
    const allowedAmounts = priced.quote ? [...priced.quote.allowed_amounts, ...approvedAmounts] : undefined;
    const review = await reviewReply({ apiKey: LOVABLE_API_KEY, history, draft: reply, channel, canon: `${engineBrief}${approved ? `\n${approved}` : ""}\n\n${canon}`, allowedAmounts });
    if (review.blocked) {
      // Out-of-area ZIP (owner rule, Dec 23 2026): say so plainly and offer the interest list; never ask for more quote details.
      if (priced.quote?.in_area === false) {
        const oa = outOfAreaReply(priced.facts?.zip ?? "", speaksEs);
        return { reply: oa, confidence: 0.9, escalate: false, notify: false, knowledge_used, review: { ...review, reply: oa }, ...engine };
      }
      // Missing facts for a verified price: ask for them instead of estimating or handing off.
      const ask = priced.quote?.needs.length && !priced.quote.escalate.length
        ? askForNeeds(priced.quote.needs, /[¿¡ñáéíóú]|\b(hola|casa|cuánto|precio|baños)\b/i.test(history.filter((m) => m.role === "user").slice(-1)[0]?.content ?? "") ? "es" : lang)
        : null;
      if (ask) return { reply: ask, confidence: 0.9, escalate: false, notify: false, knowledge_used, review: { ...review, reply: ask }, ...engine };
      return { reply: STATIC_ACK, confidence: 0, escalate: true, notify: true, knowledge_used, review };
    }
    return { reply: review.reply, confidence, escalate, notify: parsed.notify === true, knowledge_used, review, ...engine };
  } catch (e) {
    console.error("[support-assistant] error", e);
    return { reply: STATIC_ACK, confidence: 0, escalate: true, knowledge_used };
  }
}

export async function notifyAdminEmail(opts: {
  channel: "sms" | "web";
  customerLabel: string;
  inboundBody: string;
  aiDraft: string | null;
  conversationId: string;
  escalated: boolean;
  confidence: number;
}): Promise<{ ok: boolean; error?: string }> {
  const BREVO_API_KEY = Deno.env.get("BREVO_API_KEY");
  if (!BREVO_API_KEY) return { ok: false, error: "BREVO_API_KEY not set" };

  const adminEmail = "hello@jointidy.co";
  const conversationUrl = `https://jointidy.co/admin/inbox?c=${opts.conversationId}`;
  const subject = opts.escalated
    ? `🚨 Tidy support: ${opts.channel.toUpperCase()} from ${opts.customerLabel}`
    : `🤖 Tidy support: AI replied to ${opts.customerLabel}`;

  const html = `
    <div style="font-family: -apple-system, system-ui, sans-serif; max-width: 560px; padding: 16px;">
      <h2 style="margin:0 0 8px;">${opts.escalated ? "Needs human reply" : "AI auto-handled"}</h2>
      <p style="margin:0 0 16px; color:#555;">
        Channel: <b>${opts.channel.toUpperCase()}</b> · From: <b>${opts.customerLabel}</b>
        · AI confidence: <b>${(opts.confidence * 100).toFixed(0)}%</b>
      </p>
      <div style="background:#f5f5f5; padding:12px; border-radius:8px; margin-bottom:12px;">
        <div style="font-size:12px; text-transform:uppercase; color:#777;">Customer message</div>
        <div style="white-space:pre-wrap;">${escapeHtml(opts.inboundBody)}</div>
      </div>
      ${opts.aiDraft ? `
      <div style="background:#eef6ff; padding:12px; border-radius:8px; margin-bottom:12px;">
        <div style="font-size:12px; text-transform:uppercase; color:#246;">AI ${opts.escalated ? "draft (NOT sent)" : "reply (sent)"}</div>
        <div style="white-space:pre-wrap;">${escapeHtml(opts.aiDraft)}</div>
      </div>` : ""}
      <a href="${conversationUrl}"
         style="display:inline-block; background:#1a73e8; color:#fff; padding:10px 16px;
                border-radius:6px; text-decoration:none;">Open conversation</a>
    </div>
  `.trim();

  try {
    // Internal admin notification — marketing: false.
    const resp = await sendViaBrevo({
      to: [{ email: adminEmail, name: "Tidy Admin" }],
      subject,
      htmlContent: html,
      marketing: false,
      sender: { name: "Tidy Home Concierge", email: "noreply@jointidy.co" },
      label: "notifyAdminEmail",
    });
    if (!resp.sent) {
      console.error("[notifyAdminEmail] brevo error", resp.status, resp.reason);
      return { ok: false, error: `brevo ${resp.status ?? ''}: ${resp.reason ?? 'send failed'}` };
    }
    return { ok: true };
  } catch (e) {
    console.error("[notifyAdminEmail] failed", e);
    return { ok: false, error: e instanceof Error ? e.message : "unknown" };
  }
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
