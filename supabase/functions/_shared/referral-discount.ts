// Tidy — referred customer's own $50 off (HALF 2 of the referral promise).
//
// /refer promises two things: "They get $50 off their first month" and "you get
// $50". The referrer's half lives in stripe-webhook (balance transaction on the
// referred customer's first paid invoice). THIS file is the referred friend's
// half — the coupon that gets attached to the checkout session.
//
// The coupon is a plain Stripe coupon, NOT a promotion code: $50.00 off, duration
// "once", no redemption limit and no expiry. There is nothing to run out.
//
// Every decision is validated server-side against public.profiles. A referral
// code from the request body is never trusted, and a bad code NEVER fails the
// checkout — it just yields no discount, with the reason logged.

/** The uncapped Stripe coupon: $50.00 off, once, no max_redemptions, no expiry. */
export const REFERRAL_COUPON_ID = "REFERRAL_50_OFF_FIRST_MONTH";

export type ReferralDiscountReason =
  | "no_code"
  | "unknown_code"
  | "self_referral"
  | "not_first_order"
  | "lookup_failed"
  | "applied";

export interface ReferralDiscountDecision {
  /** True only when the coupon should be attached to the Stripe session. */
  apply: boolean;
  /** Present only when apply is true. */
  coupon?: string;
  reason: ReferralDiscountReason;
  /** Normalized code, for metadata/logging. Empty when no code was supplied. */
  code: string;
  /** Resolved referrer, when the code matched a profile. */
  referrerUserId?: string;
}

/**
 * Decide whether the referred customer earns the $50-off-first-month coupon.
 *
 * Rules (all enforced server-side):
 *  1. The code must match a public.profiles.referral_code row.
 *  2. The resolved referrer must not be the customer checking out.
 *  3. The customer must have no paid invoice yet — "first month" means first.
 *
 * Never throws. Any failure degrades to "no discount, checkout proceeds".
 */
export async function resolveReferralDiscount(opts: {
  // deno-lint-ignore no-explicit-any
  supabase: any;
  code: string | null | undefined;
  userId: string;
}): Promise<ReferralDiscountDecision> {
  const { supabase, code, userId } = opts;
  const normalized = (code ?? "").trim().toUpperCase();

  if (!normalized) return { apply: false, reason: "no_code", code: "" };

  try {
    const { data: referrer, error: refErr } = await supabase
      .from("profiles")
      .select("user_id")
      .eq("referral_code", normalized)
      .maybeSingle();
    if (refErr) throw new Error(refErr.message);

    if (!referrer?.user_id) {
      return { apply: false, reason: "unknown_code", code: normalized };
    }
    if (referrer.user_id === userId) {
      return { apply: false, reason: "self_referral", code: normalized, referrerUserId: referrer.user_id };
    }

    const { data: paid, error: invErr } = await supabase
      .from("invoices")
      .select("id")
      .eq("user_id", userId)
      .eq("status", "paid")
      .limit(1);
    if (invErr) throw new Error(invErr.message);

    if (paid && paid.length > 0) {
      return { apply: false, reason: "not_first_order", code: normalized, referrerUserId: referrer.user_id };
    }

    return {
      apply: true,
      coupon: REFERRAL_COUPON_ID,
      reason: "applied",
      code: normalized,
      referrerUserId: referrer.user_id,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown";
    console.error(`[referral-discount] lookup failed for ${normalized}: ${message}`);
    return { apply: false, reason: "lookup_failed", code: normalized };
  }
}

/**
 * A silently missing discount is the defect this file exists to prevent, so
 * every outcome — applied or skipped — is logged with its reason.
 */
export async function logReferralDiscountDecision(opts: {
  // deno-lint-ignore no-explicit-any
  supabase: any;
  decision: ReferralDiscountDecision;
  userId: string;
  where: string;
}): Promise<void> {
  const { supabase, decision, userId, where } = opts;
  if (decision.reason === "no_code") return; // nothing to explain

  const line = `[referral-discount] ${where} user=${userId} code=${decision.code} → ${
    decision.apply ? `applied ${decision.coupon}` : `NO DISCOUNT (${decision.reason})`
  }`;
  if (decision.apply) console.log(line);
  else console.warn(line);

  try {
    await supabase.from("integration_logs").insert({
      // integration_logs.source/status are CHECK-constrained; 'referral' and
      // 'skipped' are not allowed values, so a skip is logged as a warning.
      source: "stripe",
      event: `referral_discount:${decision.reason}:${userId}`,
      status: decision.apply ? "success" : "warning",
      payload_hash: decision.code || null,
      error_message: decision.apply ? null : `referral discount skipped: ${decision.reason}`,
    });
  } catch {
    // Logging must never break a checkout.
  }
}

// ---------- Founding Home $50 off first month (owner, Dec 18 2026) ----------
// The founding offer promises "$50 off your first month" to every Founding Home.
// It reuses the same plain $50-once coupon. One $50 per member: when a referral
// discount already applies, this one is not added on top.

/** Owner switch for the founding first-month credit (on with Founding Offer v2). */
export const FOUNDING_FIRST_MONTH_CREDIT = true;

export interface FoundingDiscountDecision {
  apply: boolean;
  coupon?: string;
  reason: "off" | "not_founding" | "not_first_order" | "lookup_failed" | "applied";
}

/** True when the customer holds an active founding grant or booked through a partner sign (by user id or email) and has no paid invoice yet. One $50 per member. Never throws. */
export async function resolveFoundingDiscount(opts: {
  // deno-lint-ignore no-explicit-any
  supabase: any;
  userId: string;
  email: string | null | undefined;
}): Promise<FoundingDiscountDecision> {
  if (!FOUNDING_FIRST_MONTH_CREDIT) return { apply: false, reason: "off" };
  const { supabase, userId } = opts;
  const email = (opts.email ?? "").trim().toLowerCase();
  try {
    let q = supabase.from("founding_grants").select("id").eq("status", "active").limit(1);
    q = email ? q.or(`user_id.eq.${userId},email.ilike.${email}`) : q.eq("user_id", userId);
    const { data: grants, error } = await q;
    if (error) throw new Error(error.message);
    if (!grants || grants.length === 0) {
      // Partner sign (owner, Dec 21 2026): a booking that came through a partner
      // sign carries partner_credit_cents; it earns the same one-time $50.
      let r = supabase.from("reservations").select("id").gt("partner_credit_cents", 0).neq("status", "canceled").limit(1);
      r = email ? r.or(`user_id.eq.${userId},email.ilike.${email}`) : r.eq("user_id", userId);
      const { data: partner, error: pErr } = await r;
      if (pErr) throw new Error(pErr.message);
      if (!partner || partner.length === 0) return { apply: false, reason: "not_founding" };
    }
    const { data: paid, error: invErr } = await supabase.from("invoices").select("id").eq("user_id", userId).eq("status", "paid").limit(1);
    if (invErr) throw new Error(invErr.message);
    if (paid && paid.length > 0) return { apply: false, reason: "not_first_order" };
    return { apply: true, coupon: REFERRAL_COUPON_ID, reason: "applied" };
  } catch (err) {
    console.error(`[founding-discount] lookup failed for ${userId}: ${err instanceof Error ? err.message : "unknown"}`);
    return { apply: false, reason: "lookup_failed" };
  }
}
