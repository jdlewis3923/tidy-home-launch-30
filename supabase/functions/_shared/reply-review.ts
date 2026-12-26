// Pre-send review for every customer reply the support assistant drafts (SMS + web chat).
// 1) lintReply: hard rules checked in code (cannot be talked around).
// 2) A second model pass reads the conversation as a sales manager would: diagnoses what the
//    customer is actually stuck on, checks the draft against the rubric and canon prices,
//    and returns a corrected reply. The corrected reply is linted again; if it still fails,
//    the conversation escalates to Tidy Customer Care instead of sending a bad text.
import { vendorFetch } from "./http.ts";
import { lintReply, isPricePushback, diagnoseReply } from "./reply-lint.ts";
import { unverifiedAmounts } from "./quote-engine.ts";

export type ObjectionType =
  | "none" | "price" | "value" | "billing_confusion" | "service_mismatch" | "trust" | "timing" | "other";

export type ReviewResult = {
  reply: string;
  passed: boolean;        // draft went out unchanged
  revised: boolean;       // reviewer rewrote it
  blocked: boolean;       // still failing after revision -> escalate
  objection: ObjectionType;
  issues: string[];
};

const RUBRIC = `You review a reply that Tidy Home Concierge's automated assistant drafted, BEFORE it is sent to a customer. You think like a top sales manager.

STEP 1 — Diagnose the customer's latest message. objection is one of:
none (just a question), price (genuinely outside budget), value (doesn't see what they get), billing_confusion (misreads how billing works, e.g. thinks the monthly price is charged every visit), service_mismatch (wants something Tidy isn't: one-time, outside-only, etc.), trust (unsure about a company in their home), timing (when can you come), other.
If the customer pushes back on price or says "never mind" / "too much" and has not yet said WHY, the correct reply contains NO dollar amounts at all: acknowledge, then ask one short diagnosing question that does not invite negotiation (e.g. occasional cleaning or someone to consistently take care of their home?).

STEP 2 — Check the draft. It FAILS if any is true:
- It doesn't answer the customer's exact question first.
- It handles an objection with the wrong response for its type, or repeats prices after a price pushback instead of diagnosing.
- Any price is not in CANON PRICES (founding first month = monthly price minus $50; "about $X per visit" must match canon).
- A plan price appears next to a frequency without "/month" ("al mes" in Spanish) right after it. Correct: "$514/month for a cleaning every 2 weeks" / "$514 al mes por una limpieza cada 2 semanas".
- It promises a date, time or start ("tomorrow", "this week") or anything Tidy doesn't have. First visits are scheduled in the order members book.
- It invents a discount, custom price, or negotiates. Prices are fixed.
- Tone: must be friendly, high-energy, and clearly Tidy's automated customer care system — not a person, not stiff.
- Wrong language (reply in the customer's language; Miami Latin Spanish: "grama", "contratar").
- It sounds like an advertisement instead of a continuation of this conversation (slogans, hype openers like "Ready to enjoy...?").
- It repeats a pitch, offer or sentence Tidy already sent in this conversation, or asks for something Tidy already has.
- It mentions the $50 credit without the first-month charge, or blurs monthly billing with visit frequency.
- It applies the wrong size: a home with more bathrooms than its size includes moves up one size (see CANON PRICES).
- It claims a booking is confirmed or scheduled.
- Do not add or remove a sign-off; the signature is added at send time.

If the CANON section starts with PRICING ENGINE, every price for this customer must match it exactly; a price the engine did not give is a FAIL.

STEP 3 — If it fails, write the corrected reply (same language, same facts, keep it short). If it passes, return it unchanged.

Return JSON only: {"objection":"...","verdict":"pass"|"fix","issues":["..."],"reply":"<final reply>"}`;

export async function reviewReply(opts: {
  apiKey: string;
  history: { role: "user" | "assistant"; content: string }[];
  draft: string;
  channel: "sms" | "web";
  canon: string;
  customerName?: string | null;
  /** Dollar figures the pricing engine verified for this customer; any other figure blocks the reply. */
  allowedAmounts?: number[];
}): Promise<ReviewResult> {
  const { apiKey, history, draft, channel, canon } = opts;
  const lastCustomer = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
  const lint1 = lintReply(draft, channel, lastCustomer);

  const transcript = history.slice(-12)
    .map((m) => `${m.role === "user" ? "CUSTOMER" : "TIDY"}: ${m.content}`).join("\n");

  let objection: ObjectionType = isPricePushback(lastCustomer) ? "price" : "none";
  let candidate = draft;
  let modelIssues: string[] = [];
  let verdict: "pass" | "fix" = lint1.length ? "fix" : "pass";

  try {
    const resp = await vendorFetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        // Current model (2.5-pro now maps to 3.8-flash anyway). Texts keep full thinking; live web chat skips it for speed.
        model: "google/gemini-3.8-flash",
        ...(channel === "sms" ? {} : { reasoning_effort: "none" }),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `${RUBRIC}\n\nCANON PRICES:\n${canon}` },
          {
            role: "user",
            content: `CHANNEL: ${channel}\n\nCONVERSATION:\n${transcript}\n\nDRAFT REPLY:\n${draft}\n\nCODE CHECKS FAILED (must be fixed): ${lint1.length ? lint1.join("; ") : "none"}`,
          },
        ],
      }),
    });
    if (resp.ok) {
      const data = await resp.json();
      const raw = data?.choices?.[0]?.message?.content ?? "";
      const m = raw.match(/\{[\s\S]*\}/);
      const parsed = m ? JSON.parse(m[0]) : {};
      if (typeof parsed.objection === "string") objection = parsed.objection as ObjectionType;
      if (Array.isArray(parsed.issues)) modelIssues = parsed.issues.map(String).slice(0, 8);
      if (parsed.verdict === "fix") verdict = "fix";
      if (typeof parsed.reply === "string" && parsed.reply.trim()) candidate = parsed.reply.trim();
    } else {
      console.error("[reply-review] gateway", resp.status);
    }
  } catch (e) {
    console.error("[reply-review] error", e instanceof Error ? e.message : e);
  }

  let lint2 = lintReply(candidate, channel, lastCustomer);
  // A price pushback the reviewer couldn't fix gets the owner-approved diagnosing question, not a re-pitch.
  if (lint2.length && isPricePushback(lastCustomer)) {
    candidate = diagnoseReply(lastCustomer, opts.customerName);
    lint2 = lintReply(candidate, channel, lastCustomer);
  }
  if (opts.allowedAmounts) {
    const bad = unverifiedAmounts(candidate, { allowed_amounts: opts.allowedAmounts });
    if (bad.length) lint2 = [...lint2, `price not verified by the pricing engine: ${bad.map((n) => `$${n}`).join(", ")}`];
  }
  const issues = [...lint1, ...modelIssues];
  const revised = candidate !== draft;
  const blocked = lint2.length > 0;
  if (blocked) issues.push(...lint2.map((i) => `after review: ${i}`));
  console.log("[reply-review]", JSON.stringify({ objection, verdict, revised, blocked, issues }));
  return { reply: candidate, passed: verdict === "pass" && !revised && !blocked, revised, blocked, objection, issues };
}
