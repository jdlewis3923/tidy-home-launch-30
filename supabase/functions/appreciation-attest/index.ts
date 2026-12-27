// Tidy Appreciation: a signed-in member confirms eligibility (self-attestation). One record per member.
// Nothing is billed unless the appreciation_benefits switch is live (isolated agent-test accounts: Stripe TEST).
// No documents are accepted or stored. Customer Care verifies only when reasonably necessary.
import '../_shared/http.ts';
import Stripe from "https://esm.sh/stripe@17.5.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { stripeModeFor, stripeSecretKeyFor } from "../_shared/stripe-mode.ts";
import { appreciationLive, applyToExistingPlan } from "../_shared/appreciation.ts";

const URL_ = Deno.env.get("SUPABASE_URL") ?? "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const Input = z.object({ category: z.enum(["senior_55", "veteran", "active_duty"]), confirm: z.literal(true), lang: z.enum(["en", "es"]).optional(), family: z.boolean().optional() }).strict();

Deno.serve(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;
  const auth = req.headers.get("Authorization");
  if (!auth) return jsonResponse({ ok: false, error: "unauthorized" }, 401);
  const userDb = createClient(URL_, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: u, error: uErr } = await userDb.auth.getUser();
  if (uErr || !u.user) return jsonResponse({ ok: false, error: "unauthorized" }, 401);
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonResponse({ ok: false, error: "invalid_input" }, 400);
  const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  if (!(await appreciationLive(admin, u.user.email))) return jsonResponse({ ok: false, error: "not_available" }, 409);

  const { data: rec, error } = await userDb.rpc("customer_attest_appreciation", { _category: parsed.data.category, _channel: parsed.data.family && parsed.data.category === "senior_55" ? "web-family" : "web", _lang: parsed.data.lang ?? "en" });
  if (error) return jsonResponse({ ok: false, error: error.message }, 400);
  const status = (rec as { status?: string } | null)?.status;
  if (status === "revoked" || status === "not_eligible") return jsonResponse({ ok: false, error: "contact_customer_care" }, 409);

  const key = stripeSecretKeyFor(stripeModeFor(u.user.email));
  if (!key) return jsonResponse({ ok: true, status, starts: null });
  try {
    const stripe = new Stripe(key, { apiVersion: "2024-12-18.acacia" as Stripe.LatestApiVersion, httpClient: Stripe.createFetchHttpClient() });
    const starts = await applyToExistingPlan(stripe, admin, u.user.id);
    return jsonResponse({ ok: true, status, starts });
  } catch (err) {
    console.error("[appreciation-attest] apply failed", err);
    await admin.from("integration_logs").insert({ source: "internal", event: "appreciation-attest.apply_failed", status: "error", error_message: String(err).slice(0, 500), detail: { user_id: u.user.id } }).then(() => {}, () => {});
    return jsonResponse({ ok: true, status, starts: null, pending: true });
  }
});
