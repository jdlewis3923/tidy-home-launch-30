import '../_shared/http.ts'; // bounds every outbound call in this invocation (timeouts)
// Tidy — Stripe Create Checkout Session
//
// Reads the flat CheckoutInputSchema from the client (translation lives in
// src/lib/checkout.ts), resolves Stripe prices from stripe_catalog BY LOOKUP KEY,
// builds line_items, and creates a subscription-mode Checkout Session.
//
// Model: size sets the per-visit price, cadence applies the volume curve, and
// the customer is ALWAYS billed monthly. Every plan price is interval=month at
// the billed amount, so quantity is always 1 and the lookup key carries the
// cadence (clean_2_biweekly, lawn_1_weekly, car_wash_plan_truck ...).
//
// Square-footage surcharges ride along as their own monthly line, priced per
// visit x visits per month.
//
// There is NO percentage discount and NO promo code. Bundling earns one free
// premium add-on a month, chosen by the customer. The one coupon that can reach
// a session is the referral reward, validated server-side in
// _shared/referral-discount.ts. The founding offer is a set of fulfilment
// promises recorded in subscription metadata (the webhook writes them onto the
// subscription row).

import Stripe from "https://esm.sh/stripe@17.5.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { withLogging } from "../_shared/withLogging.ts";
import { recordReferralAttribution } from "../_shared/referral-attribution.ts";
import {
  logReferralDiscountDecision,
  resolveReferralDiscount,
  resolveFoundingDiscount,
} from "../_shared/referral-discount.ts";
import {
  CAR_WASH_LOOKUP_KEYS,
  CLEANING_SURCHARGE,
  LAWN_SURCHARGE,
  freeAddonsPerMonth,
  cleaningLookupKey,
  lookupKeyFor,
  monthlyPrice,
  perVisitPrice,
  quantityFor,
  visitsPerMonthFor,
  type CanonCadence,
  type CanonSize,
  type WashCount,
} from "../_shared/pricing-canon.ts";
import { checkServiceLine } from "../_shared/size-validation.ts";
import { lawnCheckoutGate } from "../_shared/lawn-gate.ts";
import { cleaningCheckoutGate } from "../_shared/cleaning-gate.ts";
import { groupsFor, verifyScopeAcceptance } from "../_shared/scope.ts";
import { savePlanLines, type PlanLine } from "../_shared/plan-lines.ts";
import { stripeMode, stripeModeConflict, stripeSecretKey, stripeModeFor, stripeSecretKeyFor, stripeModeConflictFor, type StripeMode } from "../_shared/stripe-mode.ts";
import { FLORIDA_TAX, cartTriggersFloridaTax, getFloridaTaxRateId } from "../_shared/florida-tax.ts";
import { resolveDeepCleanLines } from '../_shared/deep-clean-checkout.ts';
import { checkoutFailure } from '../_shared/checkout-failure.ts';
import { firstVisitAddonLines } from '../_shared/checkout-addons.ts';
import { cartOverlapConflict } from '../_shared/addon-overlap.ts';
import { CARD_TIMING, deferredMetadata, deferredTrialEnd } from '../_shared/deferred-charge.ts';


const STRIPE_SECRET_KEY = stripeSecretKey();
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE_URL = Deno.env.get("SITE_URL") ?? "https://jointidy.co";

// Service-area ZIPs. Anything else gets a waitlist, never a checkout.
const SERVICE_ZIPS = new Set(["33156", "33183", "33186"]);

const ServiceTypeEnum = z.enum(["cleaning", "lawn", "detailing"]);
const FrequencyEnum = z.enum(["monthly", "biweekly", "weekly"]);
const SizeEnum = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]);

const CheckoutInputSchema = z.object({
  /** Ref from scope-accept: the customer's stored "I've read what's included" rows. */
  scope_acceptance_ref: z.string().trim().max(80).optional(),
  reservation_id: z.string().uuid().optional(),
  /** Sent by pages that save the card without a charge: the first charge then waits for the first completed visit. */
  card_timing: z.literal(CARD_TIMING).optional(),
  services: z
    .array(
      z.object({
        service: ServiceTypeEnum,
        size: SizeEnum,
        frequency: FrequencyEnum,
        /** Interior sq ft (cleaning) or turf sq ft (lawn) — drives the surcharge. */
        sq_ft: z.number().int().min(0).max(100000).nullable().optional(),
      }),
    )
    .min(1)
    .max(3),

  // The UNDERLYING size inputs — the server recomputes size and rejects a
  // mismatch, so a hand-crafted POST cannot buy a size it isn't.
  bedrooms: z.number().int().min(0).max(20).nullable().optional(),
  cleaning_range: z.union([SizeEnum, z.literal('quote')]).nullable().optional(),
  billing_period: z.enum(['monthly','yearly']).default('monthly'),
  bathrooms: z.number().min(0).max(20).nullable().optional(),
  lawn_choice: z.enum(["small", "standard", "large", "over"]).nullable().optional(),
  vehicle_class: z
    .enum(["sedan", "coupe", "suv", "crossover", "truck", "suv3row", "van"])
    .nullable()
    .optional(),


  addons: z
    .array(z.object({ addon_name: z.string().min(1).max(64), qty: z.number().int().min(1).max(20) }))
    .max(50)
    .default([]),
  car_wash: z
    .object({ size: SizeEnum, washes: z.union([z.literal(1), z.literal(2)]) })
    .optional(),
  referral_code: z.string().trim().min(1).max(64).optional(),
  zip: z.string().regex(/^\d{5}$/),
  preferred_day: z.string().max(20).optional(),
  preferred_time: z.string().max(20).optional(),
  lang: z.enum(["en", "es"]).default("en"),
  heard_from: z.enum(["door_hanger", "google", "nextdoor", "facebook_instagram", "referral", "partner_location", "other"]).optional(),
  // Attribution
  gclid: z.string().max(500).optional(),
  utm_source: z.string().max(500).optional(),
  utm_medium: z.string().max(500).optional(),
  utm_campaign: z.string().max(500).optional(),
  utm_content: z.string().max(500).optional(),
  utm_term: z.string().max(500).optional(),
  /** Which door hanger side the signup walked through: doorhanger_en | doorhanger_es. */
  landing_source: z.string().max(64).optional(),
  /** hero | card | unknown — which door-hanger panel was scanned. */
  qr_placement: z.string().max(16).optional(),
  /** ZIP printed on the scanned hanger. */
  qr_zip: z.string().max(10).optional(),
  qr_route: z.string().max(24).optional(),
  access_water_spigot: z.boolean().optional(),
  access_electrical_outlet: z.boolean().optional(),
  access_washing_allowed: z.boolean().optional(),
  add_to_existing: z.boolean().default(false),
});


/** The price id for the active Stripe mode — test bookings use the test twin. */
// deno-lint-ignore no-explicit-any
function priceIdOf(row: any, mode: StripeMode): string {
  const id = mode === "test" ? row?.stripe_price_id_test ?? null : row?.stripe_price_id ?? null;
  if (!id) throw new Error(`no ${mode}-mode price id for lookup_key ${row?.lookup_key ?? row?.addon_name}`);
  return id;
}

Deno.serve(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;

  if (!STRIPE_SECRET_KEY) {
    return jsonResponse({ ok: false, error: "Stripe not configured" }, 500);
  }
  const modeConflict = stripeModeConflict();
  if (modeConflict) {
    console.error("[stripe-create-checkout]", modeConflict);
    return jsonResponse({ ok: false, error: `Stripe misconfigured: ${modeConflict}` }, 500);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return jsonResponse({ ok: false, error: "unauthorized" }, 401);

  const supabaseAuth = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await supabaseAuth.auth.getUser();
  if (userErr || !userData.user) {
    return jsonResponse({ ok: false, error: "unauthorized" }, 401);
  }
  const user = userData.user;
  // Per-account Stripe mode: isolated test accounts use test keys and test prices only.
  const mode = stripeModeFor(user.email);
  const secretKey = stripeSecretKeyFor(mode);
  const accountModeConflict = stripeModeConflictFor(mode);
  if (!secretKey || accountModeConflict) {
    console.error("[stripe-mode]", accountModeConflict ?? `${mode} key missing`);
    return jsonResponse({ ok: false, error: "Stripe misconfigured" }, 500);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: "invalid JSON body" }, 400);
  }

  const parsed = CheckoutInputSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ ok: false, error: "validation_failed", details: parsed.error.flatten() }, 400);
  }
  const input = parsed.data;
  { const overlap = cartOverlapConflict(input.addons); if (overlap) return jsonResponse({ ok: false, error: overlap }, 409); }
  // Prepaid Year: cleaning plans only. One Stripe subscription cannot mix
  // monthly and annual prices, so lawn, car care, add-ons and add-to-plan
  // stay monthly.
  if (input.billing_period === 'yearly') {
    if (input.add_to_existing) return jsonResponse({ ok: false, error: 'yearly_new_plan_only' }, 409);
    if (input.car_wash || input.addons.length > 0 || input.services.some((s) => s.service !== 'cleaning')) {
      return jsonResponse({ ok: false, error: 'yearly_cleaning_only' }, 409);
    }
  }

  // Owner rule (Dec 21 2026): no customer is ever sent to a Stripe-hosted page. New plans take the card on
  // the site's own form (`create-stripe-payment-intent`); this function only adds a service to an existing plan.
  if (!input.add_to_existing) return jsonResponse({ ok: false, error: 'hosted_checkout_retired' }, 410);

  if (input.add_to_existing && (input.services.length !== 1 || input.addons.length > 0 || input.car_wash)) {
    return jsonResponse({ ok: false, error: "add_service_requires_one_recurring_service" }, 400);
  }

  // Lawn added to an existing plan must be measured from above first — it goes
  // through lawn-plan-change (pending verification), never straight onto Stripe.
  if (input.add_to_existing && input.services[0]?.service === "lawn") {
    return jsonResponse({ ok: false, error: "lawn_requires_verification" }, 409);
  }

  if (!SERVICE_ZIPS.has(input.zip)) {
    return jsonResponse({ ok: false, error: "zip_outside_service_area" }, 400);
  }

  // The Car Wash Add-On requires an active lawn or cleaning plan.
  const hasHomeService = input.services.some((s) => s.service === "lawn" || s.service === "cleaning");
  if (input.car_wash && !hasHomeService) {
    return jsonResponse({ ok: false, error: "car_wash_requires_home_service" }, 400);
  }

  // Car Wash and Car Detail are mutually exclusive — never both in one cart.
  const hasCarWashLine = !!input.car_wash;
  const hasCarDetailLine = input.services.some((s) => s.service === "detailing");
  if (hasCarWashLine && hasCarDetailLine) {
    return jsonResponse(
      { ok: false, error: "Shine Wash already includes your car washes — you can't have both Shine Wash and the Car Wash Add-On in the same cart." },
      400,
    );
  }

  // ---------- Recompute every size server-side ----------
  for (const s of input.services) {
    const check = checkServiceLine({
      service: s.service,
      claimedSize: s.size,
      sqFt: s.sq_ft ?? null,
      inputs: {
        bedrooms: input.bedrooms ?? null,
        cleaning_range: input.cleaning_range ?? null,
        home_sq_ft: s.service === 'cleaning' ? s.sq_ft ?? null : null,
        bathrooms: input.bathrooms ?? null,
        lawn_choice: input.lawn_choice ?? null,
        turf_sq_ft: s.service === "lawn" ? s.sq_ft ?? null : null,
        vehicle_class: input.vehicle_class ?? null,
      },
    });
    if (!check.ok) {
      return jsonResponse({ ok: false, error: check.error, detail: check.detail }, 400);
    }
  }


  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const fail = (error: string, status: number, details: Record<string, unknown> = {}) => checkoutFailure(supabase, user.id, input.reservation_id, error, status, details);
  if (!input.heard_from && !input.add_to_existing) return jsonResponse({ ok: false, error: "heard_from_required" }, 400);
  const { data: guideAccepted, error: guideError } = await supabase.rpc('member_guide_accepted', { _user: user.id });
  if (guideError || !guideAccepted) return fail('member_guide_acceptance_required', 409);
  // New cleaning selections require measured size and staffing before billing.
  // Verification also applies to legacy clients; omitting a range cannot bypass it.
  const cleaningError = await cleaningCheckoutGate(supabase, user.email, input.zip, input.services.find(s => s.service === 'cleaning')?.size ?? null, input.reservation_id);
  if (cleaningError) return fail(cleaningError, 409);
  // Launch gate (launch_config): car care — Shine Wash or the Car Wash Add-On —
  // cannot convert to paid before its conversion date.
  if (input.car_wash || input.services.some((s) => s.service === "detailing")) {
    const { data: open } = await supabase.rpc("launch_conversion_open", { _scope: "car" });
    if (open === false) {
      const { data: row } = await supabase.from("launch_config").select("conversion_date").eq("scope", "car").maybeSingle();
      return fail('car_care_conversion_not_open', 409, { opens: row?.conversion_date ?? null });
    }
  }


  // ---------- Lawn: verified from aerial imagery before conversion ----------
  {
    const lawnLine = input.services.find((s) => s.service === "lawn");
    const gate = await lawnCheckoutGate(supabase, user.email, lawnLine ? Number(lawnLine.size) : null);
    if (!gate.ok) return fail(gate.error, 409, { detail: gate.detail });
  }

  // ---------- Scope: a stored "what's included" acceptance for every service ----------
  {
    const scope = await verifyScopeAcceptance(supabase, {
      ref: input.scope_acceptance_ref, email: user.email, userId: user.id,
      groups: groupsFor(input.services.map((s) => s.service), !!input.car_wash),
    });
    if (!scope.ok) return fail('scope_acceptance_required', 409, { missing: scope.missing });
  }

  try {
    const result = await withLogging({
      source: "stripe",
      event: "checkout.session.create",
      payload: {
        user_id: user.id,
        services: input.services.map((s) => `${s.service}:${s.size}:${s.frequency}`),
      },
      fn: async () => {
        const stripe = new Stripe(secretKey, {
          apiVersion: "2024-12-18.acacia",
          httpClient: Stripe.createFetchHttpClient(),
        });

        // ---------- Resolve recurring prices by lookup key ----------
        // The cadence is part of the key; every price is monthly, quantity 1.
        const yearly = input.billing_period === 'yearly';
        const keyFor = (s: { service: string; size: number; frequency: string }) =>
          yearly
            ? cleaningLookupKey(s.size as CanonSize, s.frequency as CanonCadence, true)
            : lookupKeyFor(s.service as never, s.size as CanonSize, s.frequency as CanonCadence);
        const serviceKeys = input.services.map((s) => keyFor(s));
        const carWashKey = input.car_wash
          ? CAR_WASH_LOOKUP_KEYS[input.car_wash.size as CanonSize][input.car_wash.washes as WashCount]
          : null;

        const surchargeKeys = ["surcharge_cleaning_xl", "surcharge_lawn_xl"];
        // Prices come from THIS MEMBER'S rate card (founding homes keep theirs
        // forever, including size and cadence changes) — never the current one.
        const { data: rcv } = await supabase.rpc("member_rate_card_version", { _user: user.id });
        const rateCardVersion = typeof rcv === "number" ? rcv : 1;
        const { data: priceRows, error: priceErr } = await supabase
          .from("stripe_catalog")
          .select("lookup_key:canon_key, stripe_lookup_key:lookup_key, service_type, stripe_price_id, stripe_price_id_test, price_cents")
          .eq("rate_card_version", rateCardVersion)
          .in("canon_key", [
            ...serviceKeys,
            ...(carWashKey ? [carWashKey] : []),
            ...surchargeKeys,
          ])
          .eq("active", true);
        if (priceErr) throw new Error(`catalog read failed: ${priceErr.message}`);

        // deno-lint-ignore no-explicit-any
        const line_items: any[] = [];
        // Only car-care line items can ever carry Florida sales tax; residential
        // cleaning and lawn care are nontaxable services in Florida.
        const carCareIndices = new Set<number>();

        /** Per-visit surcharge for a line, or 0. Above the band it is a quote. */
        const surchargeFor = (service: string, sqFt?: number | null): number => {
          if (!sqFt) return 0;
          if (service === "cleaning") {
            if (sqFt > 7000) return -1;
            return 0;
          }
          // Lawn: retired surcharge — the size bands (and aerial verification) replace it.
          return 0;
        };

        // What each line costs the customer this month, for the parity check and
        // for the subscription snapshot the webhook writes.
        const planLines: Array<Record<string, unknown>> = [];

        for (const s of input.services) {
          const cadence = s.frequency as CanonCadence;
          const size = s.size as CanonSize;
          const key = keyFor(s);
          const row = priceRows?.find((r) => r.lookup_key === key);
          if (!row) throw new Error(`no active catalog price for lookup_key ${key}`);

          const surcharge = surchargeFor(s.service, s.sq_ft);
          if (surcharge < 0) throw new Error("property_requires_quote");

          if (s.service === "detailing") carCareIndices.add(line_items.length);
          line_items.push({ price: priceIdOf(row, mode), quantity: quantityFor(s.service, cadence) });

          const visits = visitsPerMonthFor(s.service, cadence);
          if (surcharge > 0) {
            // One catalog surcharge price per service, per visit. Quantity carries
            // the cadence, so switching cadence later stays correct.
            const surKey = s.service === "cleaning" ? "surcharge_cleaning_xl" : "surcharge_lawn_xl";
            const surRow = priceRows?.find((r) => r.lookup_key === surKey);
            if (!surRow) throw new Error(`no active catalog price for lookup_key ${surKey}`);
            line_items.push({ price: priceIdOf(surRow, mode), quantity: visits });
          }

          planLines.push({
            service: s.service,
            size_tier: size,
            cadence,
            surcharge_applied: surcharge > 0,
            surcharge_cents: surcharge * 100,
            visits_per_month: visits,
            per_visit_cents: Math.round((perVisitPrice(s.service, size, cadence) + surcharge) * 100),
            monthly_cents: Math.round(monthlyPrice(s.service, size, cadence, surcharge) * 100),
            lookup_key: key,
            stripe_price_id: priceIdOf(row, mode),
            // Contractor pay is deliberately NOT part of the snapshot: the plan
            // line is customer-readable. Visit pay is derived server-side from
            // canon by generate_recurring_visits.
          });
        }


        if (carWashKey) {
          const row = priceRows?.find((r) => r.lookup_key === carWashKey);
          if (!row) throw new Error(`no active catalog price for lookup_key ${carWashKey}`);
          carCareIndices.add(line_items.length);
          line_items.push({ price: priceIdOf(row, mode), quantity: 1 });
        }

        // ---------- Resolve one-time add-on prices ----------
        const extraLines = await firstVisitAddonLines(supabase, stripe, input.addons, input.services);
        if (input.addons.some(a => ['pet_hair_removal', 'interior_protect_condition', 'headlight_restoration', 'clay_bar_ceramic_coat'].includes(a.addon_name))) {
          for (let i = 0; i < extraLines.length; i++) carCareIndices.add(line_items.length + i);
        }
        line_items.push(...extraLines);

        // ---------- Florida sales tax (see _shared/florida-tax.ts) ----------
        // GATED OFF: Tidy Home Concierge LLC holds no Florida Certificate of
        // Registration, so no sales tax may be collected. `fl_sales_tax_enabled`
        // (default false) is the switch and a missing/errored row fails closed.
        const { data: taxFlagRow } = await supabase
          .from("app_settings")
          .select("value")
          .eq("key", "fl_sales_tax_enabled")
          .maybeSingle();
        const taxCollectionEnabled = taxFlagRow?.value === true;

        const taxable = taxCollectionEnabled && cartTriggersFloridaTax(input.addons);
        let taxRateId: string | null = null;
        if (taxable) {
          taxRateId = await getFloridaTaxRateId(stripe);
          for (const idx of carCareIndices) line_items[idx].tax_rates = [taxRateId];
        }

        // ---------- Bundle gift: one free premium add-on, never a percentage ----------
        const uniqueServices = new Set(input.services.map((s) => s.service)).size;
        const freeAddons = freeAddonsPerMonth(uniqueServices);

        // Dashboard add-service: append to the member's existing Stripe
        // subscription. No second Checkout Session, subscription, invoice, or
        // monthly charge is created. The new line begins on the next combined
        // renewal; proration is deliberately disabled.
        if (input.add_to_existing) {
          if(input.addons.some(a=>a.addon_name==='deep_clean'))throw new Error('book_deep_clean_after_service_visit_is_scheduled');
          const { data: localSub, error: localErr } = await supabase
            .from("subscriptions")
            .select("id, user_id, is_test, stripe_subscription_id, services, plan_lines, sizes_json")
            .eq("user_id", user.id)
            .in("status", ["active", "paused"])
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (localErr || !localSub?.stripe_subscription_id) throw new Error("existing_subscription_not_found");

          const existingServices = Array.isArray(localSub.services) ? localSub.services : [];
          const service = input.services[0].service;
          if (existingServices.includes(service)) throw new Error("service_already_on_subscription");

          const current = await stripe.subscriptions.retrieve(localSub.stripe_subscription_id);
          if (!["active", "trialing", "paused"].includes(current.status)) {
            throw new Error("existing_subscription_not_active");
          }
          const currentRecurringPriceIds = new Set(
            current.items.data.map((item) => item.price.id),
          );
          if (line_items.some((item) => currentRecurringPriceIds.has(item.price))) {
            throw new Error("service_already_on_subscription");
          }
          const existingLines = Array.isArray(localSub.plan_lines) ? localSub.plan_lines : [];
          const combinedLines = [...existingLines, ...planLines] as PlanLine[];
          const combinedServices = [...new Set([...existingServices, service])];
          const combinedSizes = {
            ...((localSub.sizes_json && typeof localSub.sizes_json === "object") ? localSub.sizes_json : {}),
            [service]: input.services[0].size,
          };
          const combinedPlanLinesId = await savePlanLines(supabase, {
            userId: user.id,
            lines: combinedLines,
            source: "add_service_existing_subscription",
          });
          if (!combinedPlanLinesId) throw new Error("could_not_persist_combined_plan");

          const updated = await stripe.subscriptions.update(localSub.stripe_subscription_id, {
            items: line_items.map((item) => ({ price: item.price, quantity: item.quantity })),
            payment_behavior: "error_if_incomplete",
            proration_behavior: "none",
            metadata: {
              ...current.metadata,
              services_json: JSON.stringify(combinedServices.map((name) => {
                const line = combinedLines.find((entry) => entry.service === name);
                return { service: name, size: line?.size_tier, frequency: line?.cadence };
              })),
              sizes_json: JSON.stringify(combinedSizes),
              plan_lines_id: combinedPlanLinesId,
              free_addons_per_month: String(freeAddonsPerMonth(combinedServices.length)),
            },
          });
          const monthlyTotalCents = updated.items.data.reduce(
            (sum, item) => sum + (item.price.unit_amount ?? 0) * (item.quantity ?? 1),
            0,
          );
          const { error: updateErr } = await supabase
            .from("subscriptions")
            .update({
              services: combinedServices,
              sizes_json: combinedSizes,
              plan_lines: combinedLines,
              monthly_total_cents: monthlyTotalCents,
              free_addons_per_month: freeAddonsPerMonth(combinedServices.length),
              surcharge_applied: combinedLines.some((line) => line.surcharge_applied),
              surcharge_cents: combinedLines.reduce((sum, line) => sum + Number(line.surcharge_cents ?? 0), 0),
            })
            .eq("id", localSub.id);
          if (updateErr) throw new Error(`local_subscription_update_failed:${updateErr.message}`);
          const { error: generateErr } = await supabase.rpc("generate_recurring_visits", {
            _subscription_id: localSub.id,
            _horizon_days: 45,
          });
          if (generateErr) throw new Error(`visit_generation_failed:${generateErr.message}`);
          // Measurement (owner brief Jan 1 2027): a paid member added a service.
          await supabase.from('account_events').insert({ user_id: user.id, event: 'service_added', service: input.services[0]?.service ?? null,
            meta: { stage: 'plan', monthly_cents: monthlyTotalCents, services: combinedServices }, is_test: (localSub as { is_test?: boolean }).is_test === true }).then(() => {}, () => {});

          return {
            ok: true as const,
            subscription_updated: true,
            stripe_subscription_id: updated.id,
            effective: "next_combined_invoice",
          };
        }

        // ---------- Subscription metadata for the webhook ----------
        // The plan snapshot is a row; metadata carries its id only. Inlining the
        // JSON blew Stripe's 500-character metadata value limit on any
        // two-service cart, which killed every bundle signup.
        const planLinesId = await savePlanLines(supabase, {
          userId: user.id,
          lines: planLines as unknown as PlanLine[],
          source: "hosted_checkout",
        });
        if (!planLinesId) throw new Error("could not persist the plan snapshot");

        const primary = planLines[0] as Record<string, unknown>;
        const subscriptionMetadata: Record<string, string> = {
          cohort: "founding_2026",
          signed_up_at: new Date().toISOString(),
          user_id: user.id,
          services_json: JSON.stringify(
            input.services.map((s) => ({ service: s.service, size: s.size, frequency: s.frequency })),
          ),
          sizes_json: JSON.stringify(Object.fromEntries(input.services.map((s) => [s.service, s.size]))),
          plan_lines_id: planLinesId,
          billing_period: input.billing_period,
          size_tier: String(primary?.size_tier ?? ""),
          cadence: String(primary?.cadence ?? ""),
          surcharge_applied: planLines.some((l) => l.surcharge_applied) ? "yes" : "no",
          surcharge_cents: String(
            planLines.reduce((sum, l) => sum + Number(l.surcharge_cents ?? 0), 0),
          ),
          addons_json: JSON.stringify(input.addons),

          car_wash_json: input.car_wash ? JSON.stringify(input.car_wash) : "",
          rate_card_version: String(rateCardVersion),
          free_addons_per_month: String(freeAddons),
          zip: input.zip,
          preferred_day: input.preferred_day ?? "",
          preferred_time: input.preferred_time ?? "",
          access_water_spigot: input.access_water_spigot === true ? "yes" : input.access_water_spigot === false ? "no" : "",
          access_electrical_outlet: input.access_electrical_outlet === true ? "yes" : input.access_electrical_outlet === false ? "no" : "",
          access_washing_allowed: input.access_washing_allowed === true ? "yes" : input.access_washing_allowed === false ? "no" : "",
          lang: input.lang,
          // Founding offer — fulfilment promises, not coupons.
          founding_zip: input.zip,
          founding_rate_locked: "yes",
          founding_free_addon_first_visit: "yes",
          founding_review_promised: "yes",
          fl_tax_applied: taxable ? "yes" : "no",
          fl_tax_pct: taxable ? String(FLORIDA_TAX.percentage) : "0",
          fl_tax_rate_id: taxRateId ?? "",
          gclid: input.gclid ?? "",
          heard_from: input.heard_from ?? "",
          utm_source: input.utm_source ?? "",
          utm_medium: input.utm_medium ?? "",
          utm_campaign: input.utm_campaign ?? "",
          utm_content: input.utm_content ?? "",
          utm_term: input.utm_term ?? "",
          landing_source: input.landing_source ?? "",
          qr_placement: input.qr_placement ?? "",
          qr_zip: input.qr_zip ?? "",
          qr_route: input.qr_route ?? "",
          referral_code: (input.referral_code ?? "").trim().toUpperCase(),
        };

        // deno-lint-ignore no-explicit-any
        const sessionParams: any = {
          mode: "subscription",
          customer_email: user.email ?? undefined,
          client_reference_id: user.id,
          line_items,
          metadata: subscriptionMetadata,
          subscription_data: { metadata: subscriptionMetadata },
          success_url: `${SITE_URL}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${SITE_URL}/checkout/canceled`,
        };

        // ---------- Referred friend's own $50 off first month ----------
        // Validated server-side: the code must resolve to another user's
        // profile and this must be the customer's first order. A bad code is
        // logged and skipped — it never fails the checkout. Stripe treats
        // `discounts` and customer-entered promo codes as mutually exclusive;
        // this session never enabled promo-code entry, so nothing conflicts.
        const referralDiscount = await resolveReferralDiscount({
          supabase,
          code: input.referral_code,
          userId: user.id,
        });
        if (referralDiscount.apply && referralDiscount.coupon) {
          sessionParams.discounts = [{ coupon: referralDiscount.coupon }];
        }
        if (!referralDiscount.apply) {
          const founding = await resolveFoundingDiscount({ supabase, userId: user.id, email: user.email });
          if (founding.apply && founding.coupon) {
            sessionParams.discounts = [{ coupon: founding.coupon }];
            sessionParams.metadata = { ...(sessionParams.metadata ?? {}), founding_credit: "50_first_month" };
          }
          console.log(`[founding-discount] user=${user.id} → ${founding.reason}`);
        }
        await logReferralDiscountDecision({
          supabase,
          decision: referralDiscount,
          userId: user.id,
          where: "checkout.session",
        });

        // Card timing (owner, Dec 21 2026): the card is saved now and the first charge waits for the first
        // completed visit (`first-charge-run`). Nothing is invoiced at checkout, so first-visit extras and the
        // first-month credit move to the first real invoice.
        if (input.card_timing === CARD_TIMING) {
          const { data: booked } = input.reservation_id
            ? await supabase.from('reservations').select('first_visit_on, email').eq('id', input.reservation_id).maybeSingle()
            : { data: null };
          const own = booked && String(booked.email ?? '').toLowerCase() === String(user.email ?? '').toLowerCase();
          const coupon = sessionParams.discounts?.[0]?.coupon ?? null;
          delete sessionParams.discounts;
          sessionParams.line_items = line_items.filter((item) => !extraLines.includes(item));
          const deferred = deferredMetadata(coupon, extraLines);
          sessionParams.metadata = { ...sessionParams.metadata, ...deferred };
          sessionParams.payment_method_collection = 'always';
          sessionParams.subscription_data = {
            metadata: { ...subscriptionMetadata, ...(sessionParams.metadata.founding_credit ? { founding_credit: sessionParams.metadata.founding_credit } : {}), ...deferred },
            trial_end: deferredTrialEnd(own ? booked!.first_visit_on : null, new Date()),
            trial_settings: { end_behavior: { missing_payment_method: 'cancel' } },
          };
          sessionParams.custom_text = { submit: { message: input.lang === 'es'
            ? 'No se cobra nada hasta después de tu primera visita.'
            : 'Nothing is charged until after your first visit.' } };
        }

        const session = await stripe.checkout.sessions.create(sessionParams);

        // Referral attribution (pending row; payout happens on first paid invoice).
        await recordReferralAttribution({
          supabase,
          stripe,
          code: input.referral_code,
          referredUserId: user.id,
          referredEmail: user.email,
          referredStripeCustomerId:
            typeof session.customer === "string" ? session.customer : session.customer?.id ?? null,
        });

        return {
          ok: true as const,
          checkout_url: session.url,
          session_id: session.id,
          free_addons_per_month: freeAddons,
        };
      },
    });

    return jsonResponse(result, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    console.error("[stripe-create-checkout] failed", message);
    return fail(message, 500);
  }
});
