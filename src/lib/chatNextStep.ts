/** Next step under a priced (or out-of-area) chat reply. The server prices everything; the browser only sends back what was quoted. */
import { supabase } from "@/integrations/supabase/client";
import { isInternalDevice } from "@/lib/internalDevice";

export type NextStep =
  | { kind: "quote"; lang: "en" | "es"; options: { label: string; url: string; monthly: number | null }[]; facts: Record<string, unknown>; consent_text: string }
  | { kind: "interest_list"; lang: "en" | "es"; zip: string };

/** Mirrors CHAT_SMS_CONSENT in supabase/functions/_shared/chat-next-step.ts (parity-tested). */
export const CHAT_SMS_CONSENT = {
  en: "Text me my quote and updates from Tidy at this number. Msg & data rates may apply. Reply STOP to opt out.",
  es: "Envíame mi cotización y novedades de Tidy por texto a este número. Pueden aplicar tarifas de mensajes y datos. Responde STOP para cancelar.",
} as const;

export const phoneOk = (v: string) => /^[2-9]\d{2}[2-9]\d{6}$/.test(v.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""));
export const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
/** Stays on the site the visitor is on (preview or live). */
export const pathOf = (url: string) => { const u = new URL(url); return `${u.pathname}${u.search}`; };

type Result = { ok: boolean; error?: string; held?: boolean };
export async function sendNextStep(body: Record<string, unknown>): Promise<Result> {
  const src = new URLSearchParams(window.location.search).get("src") || undefined;
  const { data, error } = await supabase.functions.invoke("chat-message", { body: { ...body, src, internal: isInternalDevice() } });
  if (!error) return data as Result;
  let code = "failed";
  try { code = (await (error as { context?: Response }).context!.json()).error ?? code; } catch { /* keep */ }
  return { ok: false, error: code };
}
export async function joinInterestList(email: string, zip: string): Promise<Result> {
  const { data, error } = await supabase.functions.invoke("submit-waitlist", { body: { email: email.trim(), zip, source: "web_chat" } });
  return error ? { ok: false, error: "failed" } : (data as Result);
}
