/**
 * PRICING CANON — the ONE source of truth for every price, size and promise.
 *
 * THE MODEL
 *  - Size sets the per-visit price.
 *  - Frequency applies a volume curve: monthly is the reference, biweekly x0.92,
 *    weekly x0.82.
 *  - The customer is ALWAYS billed monthly. Every Stripe price is interval=month
 *    at the BILLED amount, quantity 1.
 *  - House Cleaning and Lawn Care have nine plans each (3 sizes x 3 cadences).
 *    Car Care is one monthly plan per size — no frequency choice.
 *
 * Stripe is referenced by lookup_key, never by price ID.
 *
 * The mirror used by edge functions lives at
 * `supabase/functions/_shared/pricing-canon.ts`; `src/test/pricing-canon.test.ts`
 * fails if the two diverge or if a page ships a stale number.
 */

export type CanonService = 'cleaning' | 'lawn' | 'detailing';
export type CanonSize = 1 | 2 | 3;
/** `quote` is not a size — it means the property is above size 3 and must never be auto-booked. */
export type CleaningSize = CanonSize | 4 | 5;
export type SizeSelection = CleaningSize | 'quote';
export type CanonCadence = 'monthly' | 'biweekly' | 'weekly';
export type PriceUnit = 'per_visit' | 'per_month';
export type QuantityRule = 'cadence' | 'always_1';

export const SIZES: CanonSize[] = [1, 2, 3];
export const CADENCES: CanonCadence[] = ['monthly', 'biweekly', 'weekly'];

/** Cleaning-only expansion; lawn and vehicles retain their three existing bands. */
export const CLEANING_SIZES: CleaningSize[] = [1, 2, 3, 4, 5];
export const CLEANING_BANDS = [
  { size: 1, name: 'Size 1', range: 'Up to 1,400 sq ft', maxSqFt: 1400, baths: 2, hint: 'Usually 1–2 bedrooms' },
  { size: 2, name: 'Size 2', range: '1,400–2,200 sq ft', maxSqFt: 2200, baths: 2.5, hint: 'Usually 3 bedrooms' },
  { size: 3, name: 'Size 3', range: '2,200–3,200 sq ft', maxSqFt: 3200, baths: 3.5, hint: 'Usually 4 bedrooms' },
  { size: 4, name: 'Estate', range: '3,200–4,800 sq ft', maxSqFt: 4800, baths: 5, hint: '' },
  { size: 5, name: 'Estate Plus', range: '4,800–7,000 sq ft', maxSqFt: 7000, baths: 6.5, hint: '' },
] as const;
export const CLEANING_WALKTHROUGH_COPY = "Let's schedule a quick walkthrough";
export const CLEANING_MONTHLY: Record<CleaningSize, Record<CanonCadence, number>> = {
  1: { monthly: 139, biweekly: 256, weekly: 456 },
  2: { monthly: 189, biweekly: 348, weekly: 620 },
  3: { monthly: 279, biweekly: 514, weekly: 916 },
  4: { monthly: 425, biweekly: 782, weekly: 1396 },
  5: { monthly: 595, biweekly: 1094, weekly: 1952 },
};
export const CLEANING_PER_VISIT: Record<CleaningSize, Record<CanonCadence, number>> = {
  1: { monthly: 139, biweekly: 128, weekly: 114 },
  2: { monthly: 189, biweekly: 174, weekly: 155 },
  3: { monthly: 279, biweekly: 257, weekly: 229 },
  4: { monthly: 425, biweekly: 391, weekly: 349 },
  5: { monthly: 595, biweekly: 547, weekly: 488 },
};
export const CLEANING_BASE_PAY: Record<CleaningSize, number> = { 1: 56, 2: 76, 3: 112, 4: 170, 5: 238 };
export const ESTATE_BUDGET_HOURS = { 4: 6.0, 5: 8.7 } as const;
export function cleaningBand(size: CleaningSize) {
  return CLEANING_BANDS.find((band) => band.size === size);
}
export function cleaningSizeFromRange(size: SizeSelection, baths: number): SizeSelection {
  if (size === 'quote') return 'quote';
  if (!Number.isFinite(baths) || baths < 0) throw new Error('invalid_bathrooms');
  const band = cleaningBand(size);
  if (!band) throw new Error('invalid_cleaning_size');
  return baths > band.baths ? (size === 5 ? 'quote' : (size + 1) as CleaningSize) : size;
}
export function sizeFromHomeSqFt(sqft: number, baths: number): SizeSelection {
  if (!Number.isFinite(sqft) || sqft <= 0) throw new Error('invalid_square_footage');
  const band = CLEANING_BANDS.find((entry) => sqft <= entry.maxSqFt);
  return band ? cleaningSizeFromRange(band.size, baths) : 'quote';
}
export function cleaningLookupKey(size: CleaningSize, cadence: CanonCadence, yearly = false): string {
  const prefix = size === 4 ? 'clean_estate' : size === 5 ? 'clean_estateplus' : `clean_${size}`;
  return size >= 4 && yearly ? `${prefix}_annual_${cadence}` : `${prefix}_${cadence}${yearly ? '_annual' : ''}`;
}
export function cleaningAnnualCents(size: CleaningSize, cadence: CanonCadence): number {
  return Math.round(CLEANING_MONTHLY[size][cadence] * 100 * 12 * 90 / 100);
}
export const CLEANING_RECURRING_KEYS = CLEANING_SIZES.flatMap((size) => CADENCES.flatMap((cadence) =>
  [cleaningLookupKey(size, cadence), cleaningLookupKey(size, cadence, true)]));


/** Visits performed (and billed) per month at each cadence. */
export const VISITS_PER_MONTH: Record<CanonCadence, number> = {
  monthly: 1,
  biweekly: 2,
  weekly: 4,
};

/** Volume curve on the per-visit price. Monthly is the reference. */
export const CADENCE_FACTOR: Record<CanonCadence, number> = {
  monthly: 1,
  biweekly: 0.92,
  weekly: 0.82,
};

/** Legacy alias — visits per month, NOT a price multiplier. */
export const CADENCE_MULTIPLIER = VISITS_PER_MONTH;

/**
 * Per-visit price in whole dollars, by service, size and cadence.
 * Car Care is not per visit — see SHINE_MONTHLY.
 */
export const PER_VISIT_PRICES: Record<'cleaning' | 'lawn', Record<CanonSize, Record<CanonCadence, number>>> = {
  cleaning: {
    1: { monthly: 139, biweekly: 128, weekly: 114 },
    2: { monthly: 189, biweekly: 174, weekly: 155 },
    3: { monthly: 279, biweekly: 257, weekly: 229 },
  },
  lawn: {
    1: { monthly: 45, biweekly: 41, weekly: 37 },
    2: { monthly: 65, biweekly: 60, weekly: 53 },
    3: { monthly: 99, biweekly: 91, weekly: 81 },
  },
};

/** The amount actually billed every month. This is what the customer pays. */
export const BILLED_MONTHLY: Record<CanonService, Record<CanonSize, Record<CanonCadence, number>>> = {
  cleaning: {
    1: { monthly: 139, biweekly: 256, weekly: 456 },
    2: { monthly: 189, biweekly: 348, weekly: 620 },
    3: { monthly: 279, biweekly: 514, weekly: 916 },
  },
  lawn: {
    1: { monthly: 45, biweekly: 82, weekly: 148 },
    2: { monthly: 65, biweekly: 120, weekly: 212 },
    3: { monthly: 99, biweekly: 182, weekly: 324 },
  },
  // Car care is one plan, Shine Wash: no frequency choice, one monthly price per vehicle size.
  detailing: {
    1: { monthly: 89, biweekly: 89, weekly: 89 },
    2: { monthly: 105, biweekly: 105, weekly: 105 },
    3: { monthly: 135, biweekly: 135, weekly: 135 },
  },
};

/**
 * Shine Wash — the only car care plan (owner, 21 Dec 2026): 2 at-home maintenance hand
 * washes a month, inside and out. Monthly price by vehicle size. Shine Complete is retired.
 */
export const SHINE_MONTHLY: Record<CanonSize, number> = { 1: 89, 2: 105, 3: 135 };
export const CAR_PLAN_CODE = 'shine_wash' as const;
export const CAR_PLAN_NAME = 'Shine Wash';
export const CAR_PLAN_NAME_ES = 'Lavado Shine';
export const SHINE_WASHES_PER_MONTH = 2;

/** Full Detail, anytime — one-time, members only, never a free gift. Its own car job. */
export const CAR_DETAIL_ONCE_PRICES: Record<CanonSize, number> = { 1: 199, 2: 229, 3: 319 };
export const CAR_DETAIL_ONCE_LOOKUP_KEYS: Record<CanonSize, string> = {
  1: 'car_detail_once_sedan',
  2: 'car_detail_once_suv',
  3: 'car_detail_once_truck',
};
export const CAR_DETAIL_ONCE_GIFT_ELIGIBLE = false;

/** Retired Shine Complete prices: archived in Stripe, never sold. */
export const RETIRED_CAR_LOOKUP_KEYS = ['shine_1', 'shine_2', 'shine_3'] as const;

/** Car Pro hours on the job, by vehicle size. The plan's monthly hours are 2 washes. */
export const CAR_BUDGET_HOURS: { wash: Record<CanonSize, number>; detail: Record<CanonSize, number> } = {
  wash: { 1: 0.6, 2: 0.75, 3: 1 },
  detail: { 1: 3, 2: 3.5, 3: 4.5 },
};

/**
 * The headline figure for a service at its smallest size: the MONTHLY BILL.
 * "House cleaning from $139 a month. Lawn care from $45 a month.
 *  Car care from $89 a month."
 */
export const SIZE_PRICES: Record<CanonService, Record<CanonSize, number>> = {
  cleaning: { 1: 139, 2: 189, 3: 279 },
  lawn: { 1: 45, 2: 65, 3: 99 },
  detailing: { 1: 89, 2: 105, 3: 135 },
};

/**
 * Stripe lookup keys — 21 recurring prices, every one interval=month.
 * Car Care has one key per size, reused across cadences because it has
 * no cadence choice.
 */
export const SERVICE_LOOKUP_KEYS: Record<CanonService, Record<CanonSize, Record<CanonCadence, string>>> = {
  cleaning: {
    1: { monthly: 'clean_1_monthly', biweekly: 'clean_1_biweekly', weekly: 'clean_1_weekly' },
    2: { monthly: 'clean_2_monthly', biweekly: 'clean_2_biweekly', weekly: 'clean_2_weekly' },
    3: { monthly: 'clean_3_monthly', biweekly: 'clean_3_biweekly', weekly: 'clean_3_weekly' },
  },
  lawn: {
    1: { monthly: 'lawn_1_monthly', biweekly: 'lawn_1_biweekly', weekly: 'lawn_1_weekly' },
    2: { monthly: 'lawn_2_monthly', biweekly: 'lawn_2_biweekly', weekly: 'lawn_2_weekly' },
    3: { monthly: 'lawn_3_monthly', biweekly: 'lawn_3_biweekly', weekly: 'lawn_3_weekly' },
  },
  detailing: {
    1: { monthly: 'car_wash_plan_sedan', biweekly: 'car_wash_plan_sedan', weekly: 'car_wash_plan_sedan' },
    2: { monthly: 'car_wash_plan_suv', biweekly: 'car_wash_plan_suv', weekly: 'car_wash_plan_suv' },
    3: { monthly: 'car_wash_plan_truck', biweekly: 'car_wash_plan_truck', weekly: 'car_wash_plan_truck' },
  },
};

export function lookupKeyFor(service: CanonService, size: CleaningSize, cadence: CanonCadence): string {
  if (service === 'cleaning') return cleaningLookupKey(size, cadence);
  if (size > 3) throw new Error('invalid_service_size');
  return SERVICE_LOOKUP_KEYS[service][size as CanonSize][cadenceFor(service, cadence)];
}

/** Car Care is always monthly, whatever the UI last remembered. */
export function cadenceFor(service: CanonService, cadence: CanonCadence): CanonCadence {
  return SERVICE_QUANTITY_RULE[service] === 'always_1' ? 'monthly' : cadence;
}

/** The 21 live recurring lookup keys, in catalogue order. */
export const ALL_RECURRING_LOOKUP_KEYS: string[] = [
  ...(['cleaning', 'lawn'] as const).flatMap((service) =>
    SIZES.flatMap((size) => CADENCES.map((cadence) => SERVICE_LOOKUP_KEYS[service][size][cadence])),
  ),
  ...SIZES.map((size) => SERVICE_LOOKUP_KEYS.detailing[size].monthly),
  ...CLEANING_RECURRING_KEYS.filter((key) => !SIZES.some((size) => CADENCES.some((cadence) => key === SERVICE_LOOKUP_KEYS.cleaning[size][cadence]))),
];

export const SERVICE_UNIT: Record<CanonService, PriceUnit> = {
  cleaning: 'per_visit',
  lawn: 'per_visit',
  detailing: 'per_month',
};

export const SERVICE_QUANTITY_RULE: Record<CanonService, QuantityRule> = {
  cleaning: 'cadence',
  lawn: 'cadence',
  detailing: 'always_1',
};

/** Customer-facing service names. */
export const SERVICE_NAMES: Record<CanonService, string> = {
  cleaning: 'House Cleaning',
  lawn: 'Lawn Care',
  detailing: 'Car Care',
};

/** Size labels, per service, in the customer's own words. */
export const SIZE_LABELS: Record<CanonService, Record<CanonSize, string>> = {
  cleaning: {
    1: 'Size 1 · up to 1,400 sq ft',
    2: 'Size 2 · 1,400–2,200 sq ft',
    3: 'Size 3 · 2,200–3,200 sq ft',
  },
  lawn: {
    1: 'Small yard',
    2: 'Standard yard',
    3: 'Large yard',
  },
  detailing: {
    1: 'Sedan / coupe',
    2: 'SUV / crossover',
    3: 'Truck / 3-row SUV / van',
  },
};

/** The detail under each size label. */
export const SIZE_HELPERS: Record<CanonService, Record<CanonSize, string>> = {
  cleaning: {
    1: 'max 2 baths',
    2: 'max 2.5 baths',
    3: 'max 3.5 baths',
  },
  lawn: {
    1: 'up to 3,000 sq ft of lawn',
    2: '3,000 – 7,000 sq ft of lawn',
    3: '7,000 – 12,000 sq ft of lawn',
  },
  detailing: {
    1: 'coupe, sedan',
    2: 'SUV, crossover',
    3: 'truck, 3-row SUV, van',
  },
};

// ---------------------------------------------------------------------------
// Surcharges — per visit, so they scale with cadence exactly like the plan.
// Above these bands, and at 5+ bedrooms, the property goes to a quote form and
// NEVER to checkout.
// ---------------------------------------------------------------------------

export const CLEANING_SURCHARGE = {
  perVisitDollars: 60,
  minSqFt: 2501,
  maxSqFt: 4000,
  label: '2,501–4,000 sq ft',
} as const;

/** RETIRED — kept for history only; never charged. The lawn bands replace it. */
export const LAWN_SURCHARGE = {
  perVisitDollars: 30,
  minSqFt: 4001,
  maxSqFt: 7500,
  label: '4,001–7,500 sq ft of turf',
} as const;

/** Cleaning surcharge per visit for a home's interior square footage. */
export function cleaningSurchargePerVisit(_sqft: number | null | undefined): number {
  // Square-foot bands now include the whole home; never add the legacy surcharge.
  return 0;
}

/** Lawn surcharge per visit for a yard's mowable turf area. */
export function lawnSurchargePerVisit(_sqft?: number | null): number {
  // RETIRED: the lawn size bands replaced the old extra-large lawn surcharge.
  return 0;
}

/** True when the property is above every purchasable band — quote by hand. */
export function cleaningNeedsQuote(bedrooms: number, sqft?: number | null): boolean {
  return !!sqft && sqft > 7000;
}

// ---------------------------------------------------------------------------
// Car Wash Add-On — per month, requires an active lawn or cleaning plan.
// ---------------------------------------------------------------------------

export const CAR_WASH_ADDON_NAME = 'Car Wash Add-On';

export type WashCount = 1 | 2;

export const CAR_WASH_PRICES: Record<CanonSize, Record<WashCount, number>> = {
  1: { 1: 39, 2: 75 },
  2: { 1: 49, 2: 95 },
  3: { 1: 65, 2: 129 },
};

export const CAR_WASH_LOOKUP_KEYS: Record<CanonSize, Record<WashCount, string>> = {
  1: { 1: 'wash_1_x1', 2: 'wash_1_x2' },
  2: { 1: 'wash_2_x1', 2: 'wash_2_x2' },
  3: { 1: 'wash_3_x1', 2: 'wash_3_x2' },
};

export const CAR_WASH_UNIT: PriceUnit = 'per_month';
export const CAR_WASH_QUANTITY_RULE: QuantityRule = 'always_1';

// ---------------------------------------------------------------------------
// The bundle is a gift, not a discount. No percentages anywhere.
//
// The gift is ONE free premium add-on per month whenever the customer holds two
// or more distinct services, and TWO at three services. The CUSTOMER
// CHOOSES which add-on they take each month; we never assign one.
// ---------------------------------------------------------------------------

/** Free premium add-ons each month, by count of DISTINCT services in the plan. */
export function freeAddonsPerMonth(serviceCount: number): number {
  return serviceCount >= 3 ? 2 : serviceCount >= 2 ? 1 : 0;
}

/** True when the plan earns the monthly free add-on. */
export function hasFreeAddonEntitlement(serviceCount: number): boolean {
  return freeAddonsPerMonth(serviceCount) > 0;
}

/** The customer picks the add-on; it is never assigned for them. */
export const FREE_ADDON_CUSTOMER_CHOICE = true;

export const BUNDLE_GIFT_COPY = {
  two: 'Add a 2nd service — you pick one free premium add-on every month.',
} as const;

// ---------------------------------------------------------------------------
// Entry prices and referral. Headline figures are MONTHLY BILLS.
// ---------------------------------------------------------------------------

/** Lowest monthly bill per service. */
export const ENTRY_MONTHLY: Record<CanonService, number> = {
  cleaning: BILLED_MONTHLY.cleaning[1].monthly,
  lawn: BILLED_MONTHLY.lawn[1].monthly,
  detailing: SHINE_MONTHLY[1],
};

/** The single company-wide entry price: the cheapest monthly bill we sell. */
export const ENTRY_PRICE_MONTHLY = ENTRY_MONTHLY.lawn;
export const ENTRY_PRICE_COPY = `from $${ENTRY_PRICE_MONTHLY} a month`;

export const HEADLINE_PRICE_COPY =
  `House cleaning from $${ENTRY_MONTHLY.cleaning} a month. ` +
  `Lawn care from $${ENTRY_MONTHLY.lawn} a month. ` +
  `Car care from $${ENTRY_MONTHLY.detailing} a month.`;

/** Referral program — give $50, get $50. Unchanged. */
export const REFERRAL_BONUS_CENTS = 5000;
/** Owner, Dec 21 2026: the referrer also earns $10 for each month the friend stays a paying member, up to 12 months. */
export const REFERRAL_MONTHLY_CENTS = 1000;
export const REFERRAL_MONTHLY_MAX = 12;

// ---------------------------------------------------------------------------
// Founding offer. These are FULFILMENT PROMISES, not coupon codes — they are
// written onto the subscription row at signup.
// ---------------------------------------------------------------------------

export const FOUNDING_OFFER = {
  headline: 'Founding neighbor offer',
  promises: [
    'Your founding rate is locked — your price never rises',
    'One free premium add-on on your first visit — you choose it',
    "Not right? Tell us within 48 hours and we'll come back and fix it, free.",
    'Capped at 25 founding homes per ZIP',
  ],
  homesPerZip: 25,
} as const;

// ---------------------------------------------------------------------------
// Trust claims — only what is provable.
// ---------------------------------------------------------------------------

export const INSURANCE_VERIFIED = false;
export const INSURED_CLAIM = 'Insured';

/** Owner rule (Jan 1 2027): no background-check or insurance credential is shown until both are verified. */
export const PRO_CLEARANCE_VERIFIED = false;
export const VETTED_CLAIM = INSURANCE_VERIFIED && PRO_CLEARANCE_VERIFIED
  ? 'Background-Checked & Insured'
  : 'Uniformed Tidy Pros';

export const VETTED_PROS_SENTENCE = INSURANCE_VERIFIED && PRO_CLEARANCE_VERIFIED
  ? 'insured, background-checked'
  : 'uniformed';

export const TRUST_CLAIMS = [
  VETTED_CLAIM,
  'Photo Report After Every Visit',
  'Cancel Anytime',
  'Your Regular Tidy Pro',
  'Serving Pinecrest, Kendall & Kendall West',
] as const;

export function trustClaims(): string[] {
  return INSURANCE_VERIFIED ? [...TRUST_CLAIMS, INSURED_CLAIM] : [...TRUST_CLAIMS];
}

// ---------------------------------------------------------------------------
// Service area — never "South Florida", never "South Miami".
// ---------------------------------------------------------------------------

export const SERVICE_AREA_ZIPS = ['33156', '33183', '33186'] as const;
export const SERVICE_AREA_LINE = 'Serving Pinecrest, Kendall and Kendall West — 33156, 33183, 33186';
export const SERVICE_AREA_SHORT = 'Pinecrest, Kendall & Kendall West';

// ---------------------------------------------------------------------------
// CONTRACTOR PAY — 40% of the visit price. NEVER shown to a customer.
// Figures are explicit dollars so no rounding rule can drift.
// ---------------------------------------------------------------------------

/** Pay per completed visit, by service and size. Cadence never moves Pro pay —
 *  the cadence discount comes out of Tidy's margin, never the Pro's. */
export const CONTRACTOR_VISIT_PAY: Record<'cleaning' | 'lawn', Record<CanonSize, Record<CanonCadence, number>>> = {
  cleaning: {
    1: { monthly: 56, biweekly: 56, weekly: 56 },
    2: { monthly: 76, biweekly: 76, weekly: 76 },
    3: { monthly: 112, biweekly: 112, weekly: 112 },
  },
  lawn: {
    1: { monthly: 18, biweekly: 18, weekly: 18 },
    2: { monthly: 26, biweekly: 26, weekly: 26 },
    3: { monthly: 40, biweekly: 40, weekly: 40 },
  },
};

/** Car Care pay, by size. */
export const CONTRACTOR_SHINE_PAY: Record<CanonSize, { maintenanceWash: number; fullDetail: number }> = {
  1: { maintenanceWash: 22, fullDetail: 100 },
  2: { maintenanceWash: 26, fullDetail: 115 },
  3: { maintenanceWash: 34, fullDetail: 160 },
};

/** The pro's share of a surcharge, per visit. */
export const CONTRACTOR_SURCHARGE_PAY = { cleaning: 24, lawn: 0 } as const;

/** Tier 2 pros earn +10% on every figure, rounded to the dollar. */
export const TIER_2_UPLIFT = 1.1;

export function withTier(dollars: number, tier: 1 | 2): number {
  return tier === 2 ? Math.round(dollars * TIER_2_UPLIFT) : dollars;
}

/**
 * Pay for one visit. Surcharge share is added when the property carries one.
 * A weekly cleaning plan's quarterly deep clean is paid as an EXTRA visit at
 * the MONTHLY rate for that size — pass cadence 'monthly' for that visit.
 */
export function contractorVisitPay(args: {
  service: CanonService;
  size: CleaningSize;
  cadence: CanonCadence;
  tier?: 1 | 2;
  surcharge?: boolean;
  /** Shine only: which kind of car visit this is. */
  shineVisit?: 'maintenance_wash' | 'full_detail';
}): number {
  const tier = args.tier ?? 1;
  if (args.service === 'cleaning' && args.size >= 4) return withTier(CLEANING_BASE_PAY[args.size], tier);
  if (args.size > 3) throw new Error('invalid_service_size');
  const size = args.size as CanonSize;
  if (args.service === 'detailing') {
    const pay = CONTRACTOR_SHINE_PAY[size];
    return withTier(args.shineVisit === 'full_detail' ? pay.fullDetail : pay.maintenanceWash, tier);
  }
  const base = CONTRACTOR_VISIT_PAY[args.service][size][cadenceFor(args.service, args.cadence)];
  const surcharge = args.surcharge ? CONTRACTOR_SURCHARGE_PAY[args.service] : 0;
  return withTier(base + surcharge, tier);
}

/** Pay for the quarterly deep clean that comes with a weekly cleaning plan. */
export function quarterlyDeepCleanPay(size: CanonSize, tier: 1 | 2 = 1, surcharge = false): number {
  return contractorVisitPay({ service: 'cleaning', size, cadence: 'monthly', tier, surcharge });
}

/**
 * A visit that is free to the customer, or blocked through no fault of the pro,
 * is PAID IN FULL. The reason is REQUIRED and audited — the database rejects a
 * blocked visit without one. Pros may only report the first two themselves;
 * the rest are admin-only.
 */
export const PAY_IN_FULL_WHEN_BLOCKED = true;

export const PAID_IN_FULL_REASONS = [
  'customer_no_access',
  'unsafe_conditions',
  'customer_canceled_same_day',
  'customer_free_visit',
  'first_visit_guarantee',
  'company_error',
] as const;
export type PaidInFullReason = (typeof PAID_IN_FULL_REASONS)[number];
export const PRO_REPORTABLE_PAID_IN_FULL_REASONS: PaidInFullReason[] = ['customer_no_access', 'unsafe_conditions'];

/** The pro's share of anything priced per job: base visits, surcharges and add-ons. */
export const CONTRACTOR_PAY_SHARE = 0.4;

/** Tier 2: +10% on the Tier 1 DOLLAR figure, rounded to the dollar. Cents in, cents out. */
export function withTierCents(cents: number, tier: 1 | 2): number {
  return tier === 2 ? Math.round((cents / 100) * TIER_2_UPLIFT) * 100 : cents;
}

/** Maps the applicants.tier column (the only two values its CHECK allows) to the pay tier. */
export function payTierFor(tier: string | null | undefined): 1 | 2 {
  return tier === 'tier_2_pro_partner' ? 2 : 1;
}

/**
 * Pro pay for an approved walkaround add-on, in cents: 40% of the catalog
 * price, then the Tier 2 uplift on the dollar figure. No other tier exists.
 */
export function addonContractorPayCents(amountCents: number, tier: string | null | undefined): number {
  return withTierCents(Math.round(amountCents * CONTRACTOR_PAY_SHARE), payTierFor(tier));
}

// ---------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------

/** Per-visit price for a size at a cadence. Shine returns its monthly price. */
export function perVisitPrice(service: CanonService, size: CleaningSize, cadence: CanonCadence): number {
  if (service === 'cleaning') return CLEANING_PER_VISIT[size][cadence];
  if (size > 3) throw new Error('invalid_service_size');
  if (service === 'detailing') return SHINE_MONTHLY[size as CanonSize];
  return PER_VISIT_PRICES.lawn[size as CanonSize][cadence];
}

/** The headline (size-1-style) figure: monthly bill at the monthly cadence. */
export function sizePrice(service: CanonService, size: CleaningSize): number {
  if (service === 'cleaning') return CLEANING_MONTHLY[size].monthly;
  if (size > 3) throw new Error('invalid_service_size');
  return SIZE_PRICES[service][size as CanonSize];
}

export function sizePriceCents(service: CanonService, size: CanonSize): number {
  return Math.round(sizePrice(service, size) * 100);
}

/** Every Stripe price is a flat monthly amount, so quantity is always 1. */
export function quantityFor(_service: CanonService, _cadence: CanonCadence): number {
  return 1;
}

/** Visits a month for a service at a cadence. Shine is its own schedule. */
export function visitsPerMonthFor(service: CanonService, cadence: CanonCadence): number {
  return SERVICE_QUANTITY_RULE[service] === 'always_1' ? SHINE_WASHES_PER_MONTH : VISITS_PER_MONTH[cadence];
}

/** Monthly billed amount for one service line, including any surcharge. */
export function monthlyPrice(
  service: CanonService,
  size: CleaningSize,
  cadence: CanonCadence,
  surchargePerVisit = 0,
): number {
  if (service === 'cleaning') return CLEANING_MONTHLY[size][cadence];
  if (size > 3) throw new Error('invalid_service_size');
  const billed = BILLED_MONTHLY[service][size as CanonSize][cadenceFor(service, cadence)];
  if (service === 'detailing') return billed;
  return billed + surchargePerVisit * VISITS_PER_MONTH[cadence];
}

export function monthlyPriceCents(
  service: CanonService,
  size: CleaningSize,
  cadence: CanonCadence,
  surchargePerVisit = 0,
): number {
  return Math.round(monthlyPrice(service, size, cadence, surchargePerVisit) * 100);
}

// ---------------------------------------------------------------------------
// Sizing. The customer is never asked to look anything up or measure anything.
// ---------------------------------------------------------------------------

/**
 * Cleaning size from bedrooms, with bathrooms as the only modifier: more baths
 * than the size allows moves the home up one size. 5+ bedrooms is a quote.
 */
export function sizeFromBedrooms(bedrooms: number, bathrooms: number): SizeSelection {
  if (bedrooms >= 5) return 'quote';
  const base: CanonSize = bedrooms <= 2 ? 1 : bedrooms === 3 ? 2 : 3;
  const bathLimit: Record<CanonSize, number> = { 1: 2, 2: 2.5, 3: 3 };
  if (bathrooms > bathLimit[base]) {
    return base === 3 ? 'quote' : ((base + 1) as CanonSize);
  }
  return base;
}

export const BATH_LIMITS: Record<CanonSize, number> = { 1: 2, 2: 2.5, 3: 3 };

/**
 * Lawn size bands — SQUARE FEET OF TURF (grass only; never house, driveway,
 * walkways, patio, pool or decking). Upper bounds are inclusive.
 */
export const LAWN_BANDS = [
  { size: 1, name: 'Small', maxSqFt: 3000 },
  { size: 2, name: 'Standard', maxSqFt: 7000 },
  { size: 3, name: 'Large', maxSqFt: 12000 },
] as const;
/** Above this turf area a lawn is never self-bookable — custom quote only. */
export const LAWN_QUOTE_ABOVE_SQFT = 12000;
export const LAWN_SIZE_NAMES: Record<CanonSize, string> = { 1: 'Small', 2: 'Standard', 3: 'Large' };
/** Shown directly under every lawn size picker, verbatim. */
export const LAWN_GRASS_ONLY_NOTE =
  "That's grass only — we don't count your house, driveway or pool. Not sure? Pick the closest size. We check it from above and tell you before your first visit.";
export const LAWN_OVER_OPTION = 'Larger than 12,000 sq ft — request a quote';

/** Lawn size from turf area. Over 12,000 sq ft is a quote. */
export function sizeFromTurfSqFt(sqft: number): SizeSelection {
  if (sqft <= 3000) return 1;
  if (sqft <= 7000) return 2;
  if (sqft <= 12000) return 3;
  return 'quote';
}

/** Verified band as stored on the reservation: '1' | '2' | '3' | 'custom'. */
export function lawnBandFromSqFt(sqft: number): '1' | '2' | '3' | 'custom' {
  const s = sizeFromTurfSqFt(sqft);
  return s === 'quote' ? 'custom' : (String(s) as '1' | '2' | '3');
}

/** What the customer drives → size. */
export type VehicleClass = 'sedan' | 'coupe' | 'suv' | 'crossover' | 'truck' | 'suv3row' | 'van';

export const VEHICLE_CLASS_SIZE: Record<VehicleClass, CanonSize> = {
  sedan: 1,
  coupe: 1,
  suv: 2,
  crossover: 2,
  truck: 3,
  suv3row: 3,
  van: 3,
};

export const VEHICLE_CLASS_LABELS: Record<VehicleClass, string> = {
  sedan: 'sedan',
  coupe: 'coupe',
  suv: 'SUV',
  crossover: 'crossover',
  truck: 'pickup truck',
  suv3row: '3-row SUV',
  van: 'van or minivan',
};

/** Shown beside the lawn selector, verbatim. */
export const LAWN_GUESS_NOTE = LAWN_GRASS_ONLY_NOTE;

// ---------------------------------------------------------------------------
// Compatibility exports generated from active public.service_scope; live views fetch scope rows.
// Keep these in sync with service-scope parity tests; never author a second scope here.
// ---------------------------------------------------------------------------

export const CLEANING_INCLUDED = [
  "Kitchen: counters and backsplash wiped, sink and faucet cleaned and shined, stovetop cleaned, outside of fridge, oven, dishwasher and microwave wiped, inside of microwave wiped, cabinet fronts spot-wiped, table and chairs wiped, floor vacuumed and mopped, trash taken out.",
  "Bathrooms: toilet inside and out, tub and shower, sink, vanity and counters, mirrors, fixtures shined, floor vacuumed and mopped, trash emptied.",
  "Every room: dusting of surfaces you can reach standing (no ladders over two steps), including window sills, picture frames, lamps, and TVs and electronics (dry dust); light switches and door handles wiped; carpets and rugs vacuumed; hard floors vacuumed and mopped; stairs and stair rails cleaned; beds made, with linens changed when a fresh set is left on the bed; trash emptied.",
  "Detail on every visit: baseboards dusted and wiped (quick pass), ceiling fan blades dusted with an extension duster (no ladder), blinds dusted (quick pass), all mirrors and glass tabletops cleaned, sliding glass door glass spot-cleaned for handprints, fingerprints and visible marks spot-cleaned on doors, door frames and around switches, sofa cushions straightened and crumbs and pet hair vacuumed off."
];

export const CLEANING_PAID_ADDONS = [
  "Deep baseboards (hand-scrubbed)",
  "Blinds, slat by slat",
  "Light fixtures, inside and out",
  "Walls and doors (full wipe)",
  "Inside oven",
  "Inside fridge",
  "Inside Oven $45",
  "Inside Fridge $35",
  "Inside Kitchen Cabinets $50",
  "Interior Windows (glass, sills, tracks) from $55",
  "Blinds, slat by slat from $55",
  "Deep Baseboard Scrub from $35",
  "Walls & Doors full wipe from $45",
  "Light Fixtures, inside & out from $45",
  "Linen Wash & Dry (wash, dry, remake one bed) $25",
  "Dishes: wash, dry & put away, one sink load $25",
  "Tile & Grout Scrub, one bathroom $45",
  "Patio/Lanai $55",
  "Garage $65",
  "Organization $75 per area"
];

export const LAWN_INCLUDED = [
  "Mow all turf on the property, front and back, at a consistent height",
  "Edge driveways, walkways and curbs",
  "Line-trim around fences, posts, trees, beds and A/C pads",
  "Blow clippings off every hard surface",
  "Pick up small debris by hand before mowing (sticks, litter)",
  "Clippings are mulched back into the lawn — not bagged or hauled",
  "Light leaves on the lawn are mulched in with every cut.",
  "Close and latch every gate used"
];

export const SHINE_MAINTENANCE_WASH = [
  "Hand wash and hand dry",
  "Wheel faces and tires cleaned, tires dressed",
  "Door jambs wiped",
  "Exterior glass and mirrors",
  "Floor mats taken out, shaken out and vacuumed",
  "Seats, carpets and floors vacuumed (between and under seats where reachable)",
  "Dashboard, steering wheel, console, cupholders and door panels wiped down",
  "Interior glass and mirrors",
  "Loose trash removed (wrappers, cups, receipts)",
  "Cargo area vacuumed only if it's empty"
];

export const SHINE_FULL_DETAIL = [
  "Carpets and mats shampooed and extracted",
  "Cloth seats extracted / leather seats cleaned",
  "Vents, crevices, seams and trim cleaned",
  "Wheel wells cleaned",
  "Spray wax on the paint",
  "Cargo area vacuumed if it's empty"
];

export const SHINE_SUMMARY = '2 maintenance hand washes a month, inside and out';

// ---------------------------------------------------------------------------
// How sizing works — published verbatim on the pricing page and in the FAQ.
// ---------------------------------------------------------------------------

export const SIZING_FAQ: { q: string; a: string }[] = [
  {
    q: 'How do I know which size I am?',
    a: "Cleaning uses interior square footage: up to 1,400, 2,200, 3,200, 4,800 or 7,000 sq ft, with bathroom limits. Above 7,000 needs a walkthrough. Lawn uses grass only: up to 3,000, 7,000 or 12,000 sq ft. Car Care uses your vehicle size.",
  },
  {
    q: 'What if I pick the wrong size?',
    a: "We verify cleaning and lawn size before conversion. A larger size needs your approval before paying. A smaller size lowers the price; we tell you. Your founding rate card stays locked.",
  },
  {
    q: 'What if I have more bathrooms than my size allows?',
    a: 'Your home moves up one size. Bathrooms drive the length of a visit more than anything else.',
  },
  {
    q: 'What if my home is over 7,000 sq ft or lawn is over 12,000 sq ft?',
    a: "Book a walkthrough for a home above 7,000 sq ft. Lawn above 12,000 sq ft needs a custom quote. Nothing is charged before you approve your price.",
  },
  {
    q: 'What happens if a visit takes longer than expected?',
    a: 'Your Pro requests extra time; you approve an add-on or size change before any extra work or charge.',
  },
  {
    q: 'Can I change how often you come?',
    a: 'Yes, from your dashboard, effective next billing cycle.',
  },
];

/** The quote path. No checkout button is ever shown for a quote-sized property. */
export const QUOTE_PHONE = '(786) 829-1141';
export const QUOTE_COPY = "Call for a quote — we'll price it by hand.";

// ---------------------------------------------------------------------------
// Car service variants — Car Wash and Car Detail are mutually exclusive.
// ---------------------------------------------------------------------------

export type CarServiceCode = 'car_wash' | 'car_detail';

export const CAR_SERVICE_DEFAULT_DURATION_MINUTES: Record<CarServiceCode, number> = {
  car_wash: 60,
  car_detail: 210,
};


/** app_settings keys an admin can edit to override the default duration. */
export const CAR_SERVICE_DURATION_SETTINGS_KEY: Record<CarServiceCode, string> = {
  car_wash: 'car_wash_duration_minutes',
  car_detail: 'car_detail_duration_minutes',
};

export const CAR_SERVICE_NAMES: Record<CarServiceCode, string> = {
  car_wash: 'Car Wash',
  car_detail: 'Car Detail',
};

// ---------------------------------------------------------------------------
// DEEP CLEAN add-on (mirror of public.addon_catalog 'deep_clean'). Member price
// by cleaning size; Pro gets 40%; never a free gift; never sold without a plan.
// ---------------------------------------------------------------------------
export const DEEP_CLEAN_PRICE: Record<CleaningSize, number> = { 1: 149, 2: 179, 3: 219, 4: 289, 5: 389 };
export const DEEP_CLEAN_PRO_PAY_PCT = 40;
/** Estate / Estate Plus first visit pays the Pro 1.5×; the member pays no reset fee. */
export const ESTATE_FIRST_VISIT_MULTIPLIER = 1.5;
