import '../_shared/http.ts'; // bounds every outbound call in this invocation (timeouts)
// Web chat ingest endpoint. Public — no JWT required.
// Same assistant + admin email path as SMS, but reply returned inline.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { analyzeConversation } from "../_shared/sales-desk.ts";
import { runSupportAssistant, notifyAdminEmail, type SupportMsg } from "../_shared/support-assistant.ts";
import { enforceRateLimit } from '../_shared/rate-limit.ts';
import { bookOptions, showsPrice, withNextStep, CHAT_SMS_CONSENT } from '../_shared/chat-next-step.ts';
import { handleNextStep, isTestVisit } from './next-step.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Per-IP rate limit — this endpoint is reachable without a session.
  const limited = await enforceRateLimit(req, { bucket: 'chat-message', limit: 20, windowSeconds: 300 });
  if (limited) return limited;

  try {
    const payload = await req.json();
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    // "Help me enroll" / "Text me this quote" under a priced reply.
    if (payload?.action) {
      const busy = await enforceRateLimit(req, { bucket: 'chat-next-step', limit: 8, windowSeconds: 300 });
      if (busy) return busy;
      const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const r = await handleNextStep(db, payload, req);
      return json(r.body, r.status);
    }
    // Only a page that can show the buttons gets them; older open pages keep the plain reply.
    const choices = payload?.choices === true;
    const isTest = isTestVisit({ src: payload?.src, internal: payload?.internal, name: payload?.name });
    const visitorId = (payload?.visitor_id || "").toString().trim();
    const message = (payload?.message || "").toString().trim();
    const email = payload?.email ? String(payload.email).trim() : null;
    const name = payload?.name ? String(payload.name).trim() : null;
    const lang: "en" | "es" = payload?.lang === "es" ? "es" : "en";
    // Optional page context from a "Chat with us" button (e.g. payment error, reservation id). Plain text, capped.
    const context = typeof payload?.context === "string" ? payload.context.replace(/[\r\n]+/g, " ").trim().slice(0, 600) : "";

    if (!visitorId || !message) {
      return new Response(
        JSON.stringify({ error: "visitor_id and message required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Find or create web conversation
    let convId: string | null = null;
    {
      const { data } = await supabase
        .from("support_conversations")
        .select("id")
        .eq("channel", "web")
        .eq("visitor_id", visitorId)
        .maybeSingle();

      if (data?.id) {
        convId = data.id;
        // Update contact info if newly known
        if (email || name) {
          await supabase
            .from("support_conversations")
            .update({
              customer_email: email || undefined,
              customer_name: name || undefined,
            })
            .eq("id", convId);
        }
      } else {
        const { data: created, error } = await supabase
          .from("support_conversations")
          .insert({
            channel: "web",
            visitor_id: visitorId,
            customer_email: email,
            customer_name: isTest ? "TEST QA" : name, // every later check reads this as a test
            status: "open",
          })
          .select("id")
          .single();
        if (error) throw error;
        convId = created.id;
      }
    }

    // Insert inbound
    await supabase.from("support_messages").insert({
      conversation_id: convId!,
      direction: "inbound",
      sender_type: "customer",
      body: message,
    });

    // Build history
    const { data: hist } = await supabase
      .from("support_messages")
      .select("sender_type, body")
      .eq("conversation_id", convId!)
      .order("created_at", { ascending: true })
      .limit(20);

    const history: SupportMsg[] = (hist || []).map((m) => ({
      role: m.sender_type === "customer" ? "user" : "assistant",
      content: m.body,
    }));
    if (context) history.unshift({ role: "user", content: `[Page context — not typed by the visitor: ${context}]` });

    const result = await runSupportAssistant(history, "web", lang, "", { choices });
    const shouldAutoSend = !result.escalate && result.confidence >= 0.7;
    // Payment failures always reach Justin, even when the assistant answers.
    // Reserve-step questions too: someone asking before they reserve is the owner's most valuable message.
    const paymentIssue = /kind=(payment_error|reserve)\b/.test(context);
    // Every in-area price ends with one next step; an out-of-area ZIP gets the interest list instead.
    const spanish = /[¿¡ñáéíóú]|\b(hola|gracias|casa|limpieza|grama|precio)\b/i.test(result.reply);
    const { quote, facts } = result;
    const priced = choices && shouldAutoSend && !paymentIssue && quote?.in_area === true && !!facts && !quote.escalate.length && showsPrice(result.reply);
    const options = priced ? bookOptions(quote, facts, spanish, payload?.src === 'claude-test' ? 'claude-test' : 'web_chat') : [];
    const nextStep = options.length
      ? { kind: "quote", lang: spanish ? "es" : "en", options, facts, consent_text: CHAT_SMS_CONSENT[spanish ? "es" : "en"] }
      : choices && shouldAutoSend && quote?.in_area === false && facts?.zip ? { kind: "interest_list", lang: spanish ? "es" : "en", zip: facts.zip } : null;
    const replyToSend = shouldAutoSend
      ? (options.length ? withNextStep(result.reply, spanish) : result.reply)
      : lang === "es"
        ? "Gracias por tu mensaje. Tidy Customer Care ya lo tiene. Para atención inmediata, llama o escribe al (786) 829-1141."
        : "Thanks for your message. Tidy Customer Care has it. For the fastest help, call or text (786) 829-1141.";

    await supabase.from("support_messages").insert({
      conversation_id: convId!,
      direction: shouldAutoSend ? "auto_reply" : "outbound",
      sender_type: "ai",
      body: replyToSend,
      ai_confidence: result.confidence,
    });

    // Everything after the reply runs in the background so the visitor gets the answer immediately.
    const after = (async () => {
      if (result.review) {
        await supabase.from("integration_logs").insert({
          source: "internal", event: "reply_review",
          status: result.review.blocked ? "error" : result.review.revised ? "warning" : "success",
          detail: { channel: "web", conversation_id: convId, outcome: result.review.blocked ? "blocked" : result.review.revised ? "revised" : "passed", objection: result.review.objection, issues: result.review.issues, sent: replyToSend.slice(0, 700) },
        }).then(() => {}, () => {});
      }
  
      // Sales desk analysis runs after the response (never slows the chat).
      {
        const bg = analyzeConversation(supabase, Deno.env.get("LOVABLE_API_KEY") ?? "", convId!, { isTest }).catch((e) => console.error("[chat-message] sales analysis", e));
        const rt = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
        if (rt?.waitUntil) rt.waitUntil(bg);
      }
  
      // They typed their email after the interest-list offer: actually add them.
      const typed = quote?.in_area === false && facts?.zip ? message.match(/[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}/i)?.[0]?.toLowerCase().replace(/[.]+$/, '') : null;
      if (typed && !isTest) {
        const { data: already } = await supabase.from("waitlist").select("id").eq("email", typed).eq("zip", facts!.zip!).limit(1);
        if (!already?.length) await supabase.from("waitlist").insert({ email: typed, zip: facts!.zip!, source: "web_chat" });
      }

      const updates: Record<string, unknown> = {};
      if (shouldAutoSend) {
        const { data: conv } = await supabase
          .from("support_conversations")
          .select("ai_handled_count")
          .eq("id", convId!)
          .single();
        updates.ai_handled_count = (conv?.ai_handled_count ?? 0) + 1;
      } else {
        updates.status = "escalated";
      }
      await supabase.from("support_conversations").update(updates).eq("id", convId!);
  
      // Email admin only on escalation OR if no human ever replied yet (kept simple: email every escalation)
      if ((!shouldAutoSend || paymentIssue) && !isTest) {
        await notifyAdminEmail({
          channel: "web",
          customerLabel: name ? `${name} (${email || visitorId})` : (email || visitorId),
          inboundBody: context ? `${message}\n\n[Context: ${context}]` : message,
          aiDraft: result.reply,
          conversationId: convId!,
          escalated: true,
          confidence: result.confidence,
        });
      }
    })().catch((e) => console.error("[chat-message] after-reply", e));
    {
      const rt = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
      if (rt?.waitUntil) rt.waitUntil(after); else await after;
    }

    return new Response(
      JSON.stringify({
        reply: replyToSend,
        review: result.review ? (result.review.blocked ? "blocked" : result.review.revised ? "revised" : "passed") : "none",
        conversation_id: convId,
        escalated: !shouldAutoSend,
        next_step: nextStep,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("[chat-message] fatal", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
