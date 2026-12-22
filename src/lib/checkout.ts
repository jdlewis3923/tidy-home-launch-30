/**
 * Tidy — Stripe Checkout client helper
 *
 * Translates the configurator's ConfigState into the flat payload that
 * `stripe-create-checkout` expects, then invokes the edge function.
 *
 * Each service line carries its SIZE (1/2/3) plus the cadence. The server
 * resolves Stripe by lookup_key and turns cadence into the subscription item
 * quantity (monthly 1, biweekly 2, weekly 4) for per-visit services only;
 * Car Care and the Car Wash Add-On are always quantity 1.
 *
 * There are no promo codes: the founding offer is a set of fulfilment promises
 * written onto the subscription row, not a coupon.
 */

import { supabase } from '@/integrations/supabase/client';
import { getUtmAttribution } from '@/lib/utm';
import { getLandingSource, getQrPlacement, getQrRoute, getQrZip } from '@/lib/landing-source';
import { STRIPE_FUNCTIONS } from '@/lib/stripe-config';
import { checkoutErrorDetails, checkoutErrorMessage } from '@/lib/checkout-error';
import {
  carWashEligible,
  sizeFor,
  sizeForCarCare,
  type ConfigState,
  type Frequency,
  type ServiceType,
} from '@/lib/dashboard-pricing';
import type { CanonSize, CleaningSize, WashCount } from '@/lib/pricing-canon';

interface CheckoutPayload {
  config: ConfigState;
  /** Visitor's active locale; defaults to 'en'. */
  lang?: 'en' | 'es';
  /** Ref from recordScopeAcceptance — the server refuses checkout without it. */
  scopeRef?: string;
}

export interface CheckoutServiceLine {
  service: ServiceType;
  size: CleaningSize;
  frequency: Frequency;
  /** Interior sq ft (cleaning) or turf sq ft (lawn) — drives the surcharge. */
  sq_ft?: number | null;
}

/** Exported for the checkout-parity test: builds the exact server payload. */
export function translate(config: ConfigState) {
  const services = config.services
    .map((svc) => {
      const frequency = config.frequencies[svc] ?? 'monthly';
      const size = sizeFor(config, svc);
      // Above size 3 is a quote — never auto-booked.
      if (!size || size === 'quote') return null;
      const sq_ft =
        svc === 'cleaning' ? config.homeSqFt ?? null : svc === 'lawn' ? config.turfSqFt ?? null : null;
      return { service: svc, size, frequency, sq_ft } as CheckoutServiceLine;
    })
    .filter((x): x is CheckoutServiceLine => !!x);


  const addons: Array<{ addon_name: string; qty: number }> = (config.addOns ?? []).map((id) => ({
    addon_name: id,
    qty: 1,
  }));

  const vehicleSize = sizeForCarCare(config.vehicleClass);
  const car_wash =
    config.carWashes && carWashEligible(config) && vehicleSize && vehicleSize !== 'quote'
      ? { size: vehicleSize as CanonSize, washes: config.carWashes as WashCount }
      : undefined;

  return { services, addons, car_wash };
}

/** Sent with every checkout from this site: the card is saved at confirm and the first charge waits for the first completed visit. Mirrors `_shared/deferred-charge.ts`. */
export const CARD_TIMING = 'after_first_visit' as const;

export async function startCheckout(payload: CheckoutPayload): Promise<void> {
  const attribution = getUtmAttribution();
  const { config, lang, scopeRef } = payload;

  const { services, addons, car_wash } = translate(config);

  const body = {
    services,
    reservation_id: config.reservationId,
    card_timing: CARD_TIMING,
    heard_from: config.heardFrom,
    addons,
    car_wash,
    referral_code: config.referralCode?.trim() || undefined,
    zip: config.zip,
    // The underlying size inputs — the server recomputes size and rejects a
    // mismatch, so a hand-crafted POST can't buy a size it isn't.
    bedrooms: config.bedrooms ? parseInt(config.bedrooms, 10) : null,
    cleaning_range: config.cleaningRange ?? null,
    billing_period: config.billingPeriod ?? 'monthly',
    bathrooms: config.bathrooms ? parseFloat(config.bathrooms) : null,
    lawn_choice: config.lawnChoice ?? null,
    vehicle_class: config.vehicleClass ?? null,
    preferred_day: config.preferredDay,
    preferred_time: config.preferredTime,
    access_water_spigot: config.hasWaterSpigot ?? undefined,
    access_electrical_outlet: config.hasElectricalOutlet ?? undefined,
    access_washing_allowed: config.washingAllowed ?? undefined,
    lang: lang ?? ('en' as const),
    gclid: attribution.gclid,
    utm_source: attribution.utm_source,
    utm_medium: attribution.utm_medium,
    utm_campaign: attribution.utm_campaign,
    utm_content: attribution.utm_content,
    utm_term: attribution.utm_term,
    // Door-hanger split: /neighbor (English) vs /vecino (Spanish).
    landing_source: getLandingSource() ?? undefined,
    // Placement is separate from source: hero = scanned off the door,
    // card = kept the tear-off and scanned later.
    qr_placement: getQrPlacement() ?? undefined,
    qr_zip: getQrZip() ?? undefined,
    qr_route: getQrRoute() ?? undefined,
    scope_acceptance_ref: scopeRef,
  };

  const { data, error } = await supabase.functions.invoke(
    STRIPE_FUNCTIONS.CREATE_CHECKOUT,
    { body },
  );

  if (error) {
    console.error('[checkout] failed', error);
    throw new Error(checkoutErrorMessage(await checkoutErrorDetails(error, data), lang ?? 'en'));
  }
  if (!data?.ok || !data?.checkout_url) {
    throw new Error(checkoutErrorMessage(data?.error ?? 'checkout_unavailable', lang ?? 'en'));
  }

  window.location.href = data.checkout_url as string;
}

/**
 * Add a service to an existing plan.
 *
 * Goes through the same server-side price validation as the initial plan, but
 * appends the service to the member's existing Stripe subscription. It never
 * creates a second subscription or a second monthly bill.
 *
 * The SIZE INPUTS are mandatory here for the same reason they are on the first
 * plan: the server recomputes the size from them and rejects a line without
 * them, so an upsell that sent only a size used to 400 every time.
 */
export async function startAddServiceCheckout(args: {
  lines: CheckoutServiceLine[];
  zip: string;
  lang?: 'en' | 'es';
  bedrooms?: number | null;
  bathrooms?: number | null;
  cleaning_range?: CleaningSize | 'quote' | null;
  lawn_choice?: 'small' | 'standard' | 'large' | 'over' | null;
  vehicle_class?: string | null;
  scopeRef?: string;
}): Promise<{ effective: 'next_combined_invoice' }> {
  const attribution = getUtmAttribution();
  const body = {
    services: args.lines,
    addons: [],
    zip: args.zip,
    bedrooms: args.bedrooms ?? null,
    cleaning_range: args.cleaning_range ?? null,
    bathrooms: args.bathrooms ?? null,
    lawn_choice: args.lawn_choice ?? null,
    vehicle_class: args.vehicle_class ?? null,
    lang: args.lang ?? ('en' as const),
    gclid: attribution.gclid,
    utm_source: attribution.utm_source,
    utm_medium: attribution.utm_medium,
    utm_campaign: attribution.utm_campaign,
    utm_content: attribution.utm_content,
    utm_term: attribution.utm_term,
    landing_source: getLandingSource() ?? undefined,
    qr_placement: getQrPlacement() ?? undefined,
    qr_zip: getQrZip() ?? undefined,
    qr_route: getQrRoute() ?? undefined,
    add_to_existing: true,
    scope_acceptance_ref: args.scopeRef,
  };


  const { data, error } = await supabase.functions.invoke(
    STRIPE_FUNCTIONS.CREATE_CHECKOUT,
    { body },
  );

  if (error) {
    console.error('[add-service checkout] failed', error);
    throw new Error(checkoutErrorMessage(await checkoutErrorDetails(error, data), args.lang ?? 'en'));
  }
  if (!data?.ok || !data?.subscription_updated) {
    throw new Error(checkoutErrorMessage(data?.error ?? 'checkout_unavailable', args.lang ?? 'en'));
  }
  return { effective: 'next_combined_invoice' };
}
