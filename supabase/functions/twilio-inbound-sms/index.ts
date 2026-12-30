// Twilio inbound SMS webhook.
// Validates X-Twilio-Signature, runs assistant, sends reply via Twilio, logs everything.
//
// RESPONSE-PATH RULE (reliability audit item 3)
// -----------------------------------------------------------------------------
// Twilio abandons an inbound webhook at ~15s and RETRIES it, which used to mean
// a slow model turned one inbound text into a duplicate reply. The model call is
// never given a deadline (aborting it still bills and it legitimately takes
// tens of seconds), so instead it is moved OFF the response path: we persist the
// inbound message, answer Twilio with empty TwiML immediately, and finish the
// assistant + reply + admin email in the background via EdgeRuntime.waitUntil.
// Every outbound HTTP hop inside that background work is bounded by vendorFetch.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { createHmac } from "node:crypto";
import { runSupportAssistant, notifyAdminEmail, type SupportMsg } from "../_shared/support-assistant.ts";
import { analyzeConversation } from "../_shared/sales-desk.ts";
import { vendorFetch } from '../_shared/http.ts';
import { handleHiringInbound } from '../_shared/hiring-inbound.ts';
import { handleMapYes, mapDb } from '../_shared/map-worker.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-twilio-signature, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Sending number comes from TWILIO_FROM_NUMBER only — never hardcoded.
const TIDY_FROM = Deno.env.get("TWILIO_FROM_NUMBER");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const TWIML_OK = `<?xml version="1.0" encoding="UTF-8"?><Response/>`;

function twiml(status = 200) {
  return new Response(TWIML_OK, {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/xml" },
  });
}

/** Run work after the response is sent, where the platform supports it. */
function runInBackground(work: Promise<unknown>) {
  const guarded = work.catch((e) => console.error("[twilio-inbound-sms] background", e));
  const rt = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(guarded);
  return guarded;
}

function validateTwilioSignature(
  authToken: string,
  signature: string,
  url: string,
  params: Record<string, string>,
): boolean {
  const sortedKeys = Object.keys(params).sort();
  const data = url + sortedKeys.map((k) => k + params[k]).join("");
  const expected = createHmac("sha1", authToken).update(data).digest("base64");
  return expected === signature;
}

// What Tidy already knows about this number: the lead record (ZIP, address, services, quote, status) and the
// last texts both ways on the Tidy number, including texts sent outside this conversation (MAP follow-ups,
// Sales desk). Best-effort: any failure returns what was found so far.
// deno-lint-ignore no-explicit-any
async function customerContext(supabase: any, phone: string): Promise<string> {
  const lines: string[] = [];
  try {
    const { data: lead } = await supabase.from("leads").select("first_name, last_name, zip, lang, source, details, created_at")
      .eq("phone", phone).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (lead) {
      const d = lead.details ?? {}; const p = d.pipeline ?? {};
      lines.push(`Lead: ${[lead.first_name, lead.last_name].filter(Boolean).join(" ") || "unknown name"}; ZIP ${lead.zip ?? "unknown"}; language ${lead.lang ?? "?"}; source ${lead.source ?? "?"}`);
      const extra = { address: d.address ?? d.street ?? null, services: d.services ?? d.services_answer ?? null, size: d.size ?? d.home_size ?? null, map_note: d.map_note ?? d.message ?? null };
      lines.push(`Details: ${JSON.stringify(extra).slice(0, 400)}`);
      if (p.status) lines.push(`Pipeline: status ${p.status}; quote ${JSON.stringify(p.quote ?? null).slice(0, 200)}; last notes ${JSON.stringify((p.history ?? []).slice(-3)).slice(0, 500)}`);
    }
  } catch (_) { /* best effort */ }
  try {
    const d = phone.replace(/\D/g, "").slice(-10);
    const { data: rec } = await supabase.from("sales_recoveries").select("first_name, zip, selections, failure, created_at")
      .ilike("phone", `%${d.slice(-7)}`).in("status", ["texted", "preview", "open"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const { data: sr } = await supabase.from("sales_conversations").select("priorities, objections, plan, quote_monthly_cents, analysis").eq("phone", phone).order("updated_at", { ascending: false }).limit(1).maybeSingle();
    const pc = sr?.analysis?.pricing_correction;
    if (pc?.type === "approved_pricing_correction") lines.push(`APPROVED PRICE CORRECTION (owner-approved; use exactly, never negotiate or extend): correct plan $${pc.monthly}/month; Tidy honors $${pc.first_month_honored} for the first month only because Tidy's earlier quote was wrong; from the second month it is $${pc.monthly}/month. Not a discount, not an extra founding credit.`);
    if (sr) lines.push(`Sales notes (use naturally, never recite): priorities ${JSON.stringify(sr.priorities ?? [])}; concerns ${JSON.stringify((sr.objections ?? []).map((o: { type: string; resolved: boolean }) => `${o.type}${o.resolved ? " (resolved: don't bring it up again)" : " (open)"}`))}; plan ${JSON.stringify(sr.plan ?? null)}; last quote ${sr.quote_monthly_cents ? `$${sr.quote_monthly_cents / 100}/month` : "none"}.`);
    if (rec) lines.push(`Booking recovery: their online booking failed on ${String(rec.created_at).slice(0, 10)}. Saved selections: ${JSON.stringify({ services: rec.selections?.services, monthly_cents: rec.selections?.price_cents, zip: rec.zip })}. If they reply YES, confirm these selections, ask only for anything missing (full name, service address, email), say Tidy Customer Care will finish the booking and text their confirmation, and set notify=true.`);
  } catch (_) { /* best effort */ }
  try {
    const sid = Deno.env.get("TWILIO_ACCOUNT_SID"), token = Deno.env.get("TWILIO_AUTH_TOKEN");
    if (sid && token) {
      const auth = "Basic " + btoa(`${sid}:${token}`);
      const base = `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json?PageSize=8`;
      const [a, b] = await Promise.all([
        vendorFetch(`${base}&To=${encodeURIComponent(phone)}`, { headers: { Authorization: auth } }).then((r) => r.json()).catch(() => ({})),
        vendorFetch(`${base}&From=${encodeURIComponent(phone)}`, { headers: { Authorization: auth } }).then((r) => r.json()).catch(() => ({})),
      ]);
      const msgs = [...(a.messages ?? []), ...(b.messages ?? [])]
        .sort((x: { date_created: string }, y: { date_created: string }) => Date.parse(x.date_created) - Date.parse(y.date_created)).slice(-12);
      if (msgs.length) lines.push("Recent texts on the Tidy number (oldest first):\n" + msgs.map((m: { direction: string; body: string }) =>
        `${m.direction === "inbound" ? "Customer" : "Tidy"}: ${String(m.body).slice(0, 300)}`).join("\n"));
    }
  } catch (_) { /* best effort */ }
  return lines.join("\n").slice(0, 4000);
}

// deno-lint-ignore no-explicit-any
async function handleConversation(supabase: any, args: {
  convId: string;
  from: string;
  body: string;
  messageSid: string | null;
}) {
  const { convId, from, body, messageSid } = args;

  // Two texts sent seconds apart get ONE combined reply: wait briefly and let the newest message's handler answer.
  await new Promise((r) => setTimeout(r, 7000));
  const { data: newest } = await supabase.from("support_messages").select("twilio_sid")
    .eq("conversation_id", convId).eq("sender_type", "customer").order("created_at", { ascending: false }).limit(1);
  if (messageSid && newest?.[0]?.twilio_sid && newest[0].twilio_sid !== messageSid) return;

  // Build history (last 20 messages)
  const { data: hist } = await supabase
    .from("support_messages")
    .select("sender_type, body")
    .eq("conversation_id", convId)
    .order("created_at", { ascending: true })
    .limit(20);

  const history: SupportMsg[] = (hist || []).map((m: { sender_type: string; body: string }) => ({
    role: m.sender_type === "customer" ? "user" : "assistant",
    content: m.body,
  }));

  // Run assistant (unbounded on purpose — off the response path)
  const result = await runSupportAssistant(history, "sms", "en", await customerContext(supabase, from));

  // Decide reply
  const shouldAutoSend = !result.escalate && result.confidence >= 0.7;
  // A YES/SÍ plan summary or a CONFIRM still goes out instantly, and the owner is alerted to set it up.
  const needsOwner = !shouldAutoSend || result.notify === true;
  // Escalations (complaint, "talk to a person", anything unsure): the assistant's own acknowledgment goes out when it
  // names the issue and carries no price, link or sales line; otherwise a plain acknowledgment in the customer's language.
  const es = /[¿¡ñáéíóú]|\b(hola|gracias|quiero|necesito|estoy|nadie|persona|precio|casa|limpieza|grama|por favor)\b/i.test(body);
  const ackOk = !!result.reply && result.reply.length <= 480 && !/\$\d|https?:|jointidy\.co|founding|fundador|book|contrat/i.test(result.reply);
  const replyToSend = shouldAutoSend
    ? result.reply
    : ackOk
      ? result.reply
      : es
        ? "Gracias por tu mensaje. Tidy Customer Care ya lo tiene y te responderá por aquí mismo.\n— Tidy Customer Care"
        : "Thanks for your message. Tidy Customer Care has it and will follow up with you right here by text.\n— Tidy Customer Care";

  // Send through send-twilio-sms so the FTSA send window, idempotency,
  // delivery callback and logging apply. The AI must never reply at 11pm on
  // a Sunday; outside the window the reply is parked in sms_outbox.
  let twilioOutboundSid: string | null = null;
  let twilioError: string | null = null;
  let twilioQueued = false;
  try {
    const sendResp = await vendorFetch(`${SUPABASE_URL}/functions/v1/send-twilio-sms`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to_phone_e164: from,
        body: replyToSend,
        idempotency_key: `support-reply-${messageSid}`,
        template_name: shouldAutoSend ? "support-ai-reply" : "support-human-ack",
        triggered_by: "twilio-inbound-sms",
      }),
    });
    const sendData = await sendResp.json().catch(() => ({}));
    if (sendResp.status === 202 && sendData?.queued === true) {
      twilioQueued = true;
    } else if (!sendResp.ok || sendData?.sent !== true) {
      twilioError = `send-twilio-sms ${sendResp.status}: ${String(sendData?.error ?? "").slice(0, 200)}`;
      console.error("[twilio-inbound-sms]", twilioError);
    } else {
      twilioOutboundSid = sendData?.message_sid ?? null;
    }
  } catch (e) {
    twilioError = e instanceof Error ? e.message : "twilio send failed";
    console.error("[twilio-inbound-sms]", twilioError);
  }

  // Log outbound (auto_reply or escalation ack). A parked or failed reply is
  // recorded as such — never as a delivered message.
  await supabase.from("support_messages").insert({
    conversation_id: convId,
    direction: shouldAutoSend ? "auto_reply" : "outbound",
    sender_type: "ai",
    body: twilioQueued ? `[queued for next send window] ${replyToSend}` : replyToSend,
    ai_confidence: result.confidence,
    twilio_sid: twilioOutboundSid,
  });

  // Pre-send review audit trail (draft vs sent, diagnosed objection, issues found).
  if (result.review) {
    await supabase.from("integration_logs").insert({
      source: "internal",
      event: "reply_review",
      status: result.review.blocked ? "error" : result.review.revised ? "warning" : "success",
      detail: {
        outcome: result.review.blocked ? "blocked" : result.review.revised ? "revised" : "passed",
        conversation_id: convId,
        objection: result.review.objection,
        issues: result.review.issues,
        sent: replyToSend.slice(0, 700),
      },
    }).then(() => {}, () => {});
  }

  // Sales desk: record what this customer wants, their quote, intent and objection (best effort).
  await analyzeConversation(supabase, Deno.env.get("LOVABLE_API_KEY") ?? "", convId).catch((e) => console.error("[twilio-inbound-sms] sales analysis", e));

  if (twilioError) {
    await supabase.from("admin_alerts").insert({
      alert_type: "support_reply_send_failed",
      title: "A support reply was not delivered",
      body: `${from}: ${twilioError}`,
      context: { conversation_id: convId, message_sid: messageSid },
    }).then(() => {}, () => {});
  }

  // Update conversation status / counters
  const updates: Record<string, unknown> = {};
  if (shouldAutoSend) {
    const { data: conv } = await supabase
      .from("support_conversations")
      .select("ai_handled_count")
      .eq("id", convId)
      .single();
    updates.ai_handled_count = (conv?.ai_handled_count ?? 0) + 1;
  }
  if (needsOwner) updates.status = "escalated";
  await supabase.from("support_conversations").update(updates).eq("id", convId);

  // Email admin — always name the person, not just the number.
  const last10 = from.replace(/\D/g, "").slice(-10);
  const { data: person } = await supabase.from("applicants").select("first_name, last_name")
    .ilike("phone", `%${last10}`).limit(1).maybeSingle();
  const { data: convName } = await supabase.from("support_conversations").select("customer_name").eq("id", convId).maybeSingle();
  const aiName = /\b(?:Hi|Hola)\s+([A-Z][a-z]+)/.exec(result.reply ?? "")?.[1]
    ?? /\bTidy,\s+([A-Z][a-z]+)\s+needs\b/.exec(body)?.[1];
  const personName = `${person?.first_name ?? ""} ${person?.last_name ?? ""}`.trim() || convName?.customer_name || aiName || "Unknown name";
  await notifyAdminEmail({
    channel: "sms",
    customerLabel: `${personName} (${from})`,
    inboundBody: body,
    aiDraft: result.reply,
    conversationId: convId,
    escalated: needsOwner,
    confidence: result.confidence,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response("method not allowed", { status: 405, headers: corsHeaders });
  }

  try {
    const formText = await req.text();
    const formData = new URLSearchParams(formText);
    const params: Record<string, string> = {};
    for (const [k, v] of formData.entries()) params[k] = v;

    const signature = req.headers.get("x-twilio-signature") || "";
    const authToken = Deno.env.get("TWILIO_AUTH_TOKEN") || "";
    const SKIP_SIG = Deno.env.get("TWILIO_SKIP_SIGNATURE") === "1";

    // Reconstruct the full URL Twilio used. Allow override via env for proxies.
    const fnUrl = Deno.env.get("TWILIO_INBOUND_URL")
      || `${Deno.env.get("SUPABASE_URL")}/functions/v1/twilio-inbound-sms`;

    if (!authToken || !signature) {
      return new Response('signature required', { status: 403, headers: corsHeaders });
    }
    if (!SKIP_SIG && authToken) {
      const ok = validateTwilioSignature(authToken, signature, fnUrl, params);
      if (!ok) {
        console.warn("[twilio-inbound-sms] invalid signature");
        return new Response("invalid signature", { status: 403, headers: corsHeaders });
      }
    } else if (!authToken) {
      console.warn("[twilio-inbound-sms] TWILIO_AUTH_TOKEN missing — skipping signature check");
    }

    const from = params["From"] || "";
    const body = params["Body"] || "";
    const messageSid = params["MessageSid"] || null;

    if (!from || !body) {
      return new Response("missing From/Body", { status: 400, headers: corsHeaders });
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // MAP texts only enter intake from the explicitly configured service
    // number, and always require a real signature even if legacy debug skips
    // are enabled. Caller phone is extracted from the message, not From.
    let mapSender = Deno.env.get('MAP_SMS_SENDER') || '';
    if (!mapSender) {
      // The owner can save MAP's sender number in the MAP inbox instead of a secret.
      const { data: senderRow } = await supabase.from('app_settings').select('value').eq('key', 'map_sms_sender').maybeSingle();
      if (typeof senderRow?.value === 'string') mapSender = senderRow.value;
    }
    if (mapSender && from === mapSender) {
      if (!validateTwilioSignature(authToken, signature, fnUrl, params)) return twiml(403);
      const mapSecret = Deno.env.get('MAP_INTAKE_SECRET');
      if (!mapSecret || !messageSid) return twiml(503);
      const response = await vendorFetch(`${SUPABASE_URL}/functions/v1/map-intake`, {
        method: 'POST', headers: {'Content-Type':'application/json','x-map-secret':mapSecret},
        body: JSON.stringify({from,subject:'MAP call message',body_text:body,received_at:new Date().toISOString(),message_id:messageSid,channel:'sms'}),
      });
      return twiml(response.ok ? 200 : 503);
    }

    // Find or create conversation by phone
    let convId: string | null = null;
    {
      const { data } = await supabase
        .from("support_conversations")
        .select("id")
        .eq("channel", "sms")
        .eq("customer_phone_e164", from)
        .maybeSingle();
      if (data?.id) {
        convId = data.id;
      } else {
        const { data: created, error } = await supabase
          .from("support_conversations")
          .insert({ channel: "sms", customer_phone_e164: from, status: "open" })
          .select("id")
          .single();
        if (error) throw error;
        convId = created.id;
      }
    }

    // Insert inbound message. Idempotent on the Twilio SID so a retry (or a
    // duplicate delivery) cannot produce a second reply.
    if (messageSid) {
      const { data: dupe } = await supabase
        .from("support_messages")
        .select("id")
        .eq("twilio_sid", messageSid)
        .eq("direction", "inbound")
        .maybeSingle();
      if (dupe?.id) {
        console.log("[twilio-inbound-sms] duplicate inbound", messageSid);
        return twiml();
      }
    }

    await supabase.from("support_messages").insert({
      conversation_id: convId,
      direction: "inbound",
      sender_type: "customer",
      body,
      twilio_sid: messageSid,
    });

    // Lifecycle consent keywords first — STOP/START/HELP are never overridden.
    {
      const kw = body.trim().toUpperCase().replace(/[^A-Z]/g, "");
      if (kw === "STOP" || kw === "START" || kw === "HELP") {
        if (kw === 'HELP') {
          // HELP must not clear an existing STOP.
          return new Response('<?xml version="1.0" encoding="UTF-8"?><Response><Message>Tidy Home Concierge: (786) 829-1141 or hello@jointidy.co. Reply START to opt in, STOP to opt out.</Message></Response>', { headers: { ...corsHeaders, 'Content-Type': 'application/xml' } });
        }
        const stopped = kw === "STOP";
        await supabase.from("contacts").update({ sms_stopped: stopped }).eq("phone", from).then(() => {}, () => {});
        if (stopped) {
          const {data:mapCalls}=await supabase.from('map_messages').select('id').eq('parsed->>phone',from);
          const mapIds=(mapCalls??[]).map((m:{id:string})=>m.id);
          if(mapIds.length)await supabase.from('map_actions').update({state:'canceled',error_message:'STOP',finished_at:new Date().toISOString()}).eq('channel','sms').in('state',['pending','failed','queued']).in('message_id',mapIds);
          await supabase.from('sms_outbox').update({status:'canceled',queued_reason:'STOP'}).eq('to_phone_e164',from).eq('status','queued').or('idempotency_key.like.map:%,idempotency_key.like.web-chat-quote:%');
          await supabase.from("message_queue").update({ status: "cancelled", error: "STOP" })
            .eq("channel", "sms").eq("status", "queued")
            .in("contact_id", (await supabase.from("contacts").select("id").eq("phone", from)).data?.map((c: { id: string }) => c.id) ?? [])
            .then(() => {}, () => {});
        }
        const reply = kw === "STOP"
          ? "You've been unsubscribed from Tidy texts. Reply START to opt back in."
          : kw === "START"
            ? "You're opted back in to Tidy texts."
            : "Tidy Home Concierge: reply STOP to opt out, START to opt in. Help: (786) 829-1141 or hello@jointidy.co.";
        await vendorFetch(`${SUPABASE_URL}/functions/v1/send-twilio-sms`, {
          method: "POST",
          headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            to_phone_e164: from, body: reply,
            idempotency_key: `consent-${kw}-${messageSid}`,
            template_name: `consent-${kw.toLowerCase()}`, triggered_by: "twilio-inbound-sms",
          }),
        }).catch(() => {});
        return twiml();
      }
    }

    // Independent cleaning businesses marked as Pro prospects must never get
    // an automated support reply or acknowledgment.
    const { data: proProspect } = await supabase
      .from("leads")
      .select("id, first_name, details")
      .eq("phone", from)
      .eq("details->>pro_prospect", "true")
      .limit(1)
      .maybeSingle();
    if (proProspect) {
      await supabase.from("admin_alerts").insert({
        alert_type: "pro_prospect_reply",
        title: "Pro prospect replied by text",
        body: `${proProspect.first_name ?? ""} ${proProspect.details?.business ?? ""} (${from}): ${body.slice(0, 300)}`,
        tier: "urgent",
        level: "action",
        category: "recruiting",
        night_ok: true,
        context: { lead_id: proProspect.id, conversation_id: convId },
      });
      if (convId) {
        await supabase.from("support_conversations").update({ status: "escalated" }).eq("id", convId);
      }
      return twiml();
    }

    // Hiring pipeline candidates get keyword handling (C/CONFIRM, R, 1, 2, YES)
    // instead of the support assistant. Unknown numbers are logged as unmatched
    // and still flow to the assistant below.
    const hiringHandled = await handleHiringInbound(supabase, from, body, messageSid).catch((e) => {
      console.error("[twilio-inbound-sms] hiring handler failed", e);
      return false;
    });
    if (hiringHandled) return twiml();
    const { data: earlyScore, error: earlyError } = await supabase.rpc('first_three_checkin_reply', { _phone: from, _body: body, _sid: messageSid ?? crypto.randomUUID() });
    if (earlyError) console.error('[twilio-inbound-sms] early score failed', earlyError.message);
    if (earlyScore?.ambiguous) {
      return new Response('<Response><Message>Please rate the visit in your Tidy account so we match your score correctly: https://jointidy.co/dashboard/history / Califica la visita en tu cuenta Tidy para identificarla correctamente.</Message></Response>', {headers:{'Content-Type':'text/xml'}});
    }
    if (earlyScore?.handled) return twiml();
    const { data: lifecycleReply, error: lifecycleError } = await supabase.rpc('lifecycle_inbound_reply', {
      _phone: from, _body: body, _sid: messageSid ?? crypto.randomUUID(),
    });
    if (lifecycleError) console.error('[twilio-inbound-sms] lifecycle reply failed', lifecycleError.message);
    if (lifecycleReply?.handled) return twiml();

    // A YES to the MAP follow-up text saves the caller's founding spot (or alerts the owner). Off while MAP replies are off.
    const mapYes = await handleMapYes(mapDb(), from, body).catch((e) => { console.error('[twilio-inbound-sms] MAP YES failed', e instanceof Error ? e.message : 'error'); return false; });
    if (mapYes) return twiml();

    // Answer Twilio now; finish the assistant work in the background.
    if (!convId) return twiml(503);
    runInBackground(handleConversation(supabase, { convId, from, body, messageSid }));

    return twiml();
  } catch (e) {
    console.error("[twilio-inbound-sms] fatal", e);
    return twiml();
  }
});
