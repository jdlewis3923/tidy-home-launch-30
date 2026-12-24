import { perVisitPrice as displayPerVisit } from '@/lib/priceDisplay';
import {
  BILLED_MONTHLY,
  CADENCE_FACTOR,
  CAR_WASH_LOOKUP_KEYS,
  CAR_WASH_PRICES,
  CLEANING_SURCHARGE,
  ENTRY_MONTHLY,
  ENTRY_PRICE_MONTHLY,
  LAWN_SURCHARGE,
  PER_VISIT_PRICES,
  REFERRAL_BONUS_CENTS,
  SERVICE_LOOKUP_KEYS,
  SERVICE_NAMES,
  SERVICE_QUANTITY_RULE,
  SERVICE_UNIT,
  SHINE_MONTHLY,
  SIZE_HELPERS,
  SIZE_LABELS,
  SIZE_PRICES,
  SIZES,
  VEHICLE_CLASS_LABELS,
  VEHICLE_CLASS_SIZE,
  VISITS_PER_MONTH,
  cleaningSurchargePerVisit,
  freeAddonsPerMonth,
  lawnSurchargePerVisit,
  lookupKeyFor,
  monthlyPrice,
  perVisitPrice,
  quantityFor,
  sizeFromBedrooms,
  sizeFromHomeSqFt,
  cleaningSizeFromRange,
  CLEANING_MONTHLY,
  CLEANING_BANDS,
  type CleaningSize,
  sizeFromTurfSqFt,
  LAWN_QUOTE_ABOVE_SQFT,

  type CanonCadence,
  type CanonService,
  type CanonSize,
  type SizeSelection,
  type VehicleClass,
  type WashCount,
} from '@/lib/pricing-canon';
import { FLORIDA_TAX, cartTriggersFloridaTax, FL_SALES_TAX_COLLECTION_ENABLED } from '@/lib/florida-tax';

// Referral reward — give $50, get $50.
export const REFERRAL_DISCOUNT_CENTS = REFERRAL_BONUS_CENTS;

// Types
export type ServiceType = CanonService;
export type Frequency = CanonCadence;
export type Size = CleaningSize;
export type { SizeSelection, VehicleClass, WashCount };


/** Plain-language lawn answers. We never ask for turf area at checkout. */
export type LawnChoice = 'small' | 'standard' | 'large' | 'over';

export interface ConfigState {
  services: ServiceType[];
  frequencies: Partial<Record<ServiceType, Frequency>>;
  /** Cleaning size, derived from bedrooms (+1 size when baths exceed the limit). */
  bedrooms: string | null;
  bathrooms: string | null;
  /** Interior square footage band answer — drives the cleaning surcharge. */
  homeSqFt: number | null;
  cleaningRange?: SizeSelection | null;
  billingPeriod?: 'monthly' | 'yearly';
  reservationId?: string;
  /** Read from the token-authorized reservation, never inferred from a ZIP. */
  foundingMember?: boolean;
  heardFrom?: string;
  /** Mowable turf area once confirmed — drives the lawn surcharge. */
  turfSqFt: number | null;

  /** Lawn size, picked by eye — we confirm from aerial imagery before visit one. */
  lawnChoice: LawnChoice | null;
  /** Car care size, derived from what they drive. */
  vehicleClass: VehicleClass | null;
  /** Optional Car Wash Add-On (per month). Requires lawn or cleaning. */
  carWashes: WashCount | null;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phone: string;
  address: string;
  city: string;
  zip: string;
  accessNotes: string;
  preferredDay: string;
  preferredTime: string;
  referralCode: string;
  addOns: string[];
  /** Live catalog quotes for selected add-ons; never a billing authority. */
  addonPrices?: Record<string, number>;
  smsConsent: boolean;
  outOfCoverage: boolean;
  /** Car step: wash and detail are mutually exclusive. */
  carVariant: 'car_wash' | 'car_detail' | null;
  /** Water/access gate — null = not yet answered. */
  hasWaterSpigot: boolean | null;
  hasElectricalOutlet: boolean | null;
  washingAllowed: boolean | null;
}

export const defaultState: ConfigState = {
  services: [],
  frequencies: {},
  bedrooms: null,
  bathrooms: null,
  homeSqFt: null,
  turfSqFt: null,
  lawnChoice: null,
  vehicleClass: null,
  carWashes: null,
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  phone: '',
  address: '',
  city: '',
  zip: '',
  accessNotes: '',
  preferredDay: '',
  preferredTime: '',
  referralCode: '',
  addOns: [],
  smsConsent: false,
  outOfCoverage: false,
  carVariant: null,
  hasWaterSpigot: null,
  hasElectricalOutlet: null,
  washingAllowed: null,
};

// ---------------------------------------------------------------------------
// Sizes — labels and derivation from the plain answers we do ask for.
// ---------------------------------------------------------------------------

export const sizeLabels = { ...SIZE_LABELS, cleaning: Object.fromEntries(CLEANING_BANDS.map(b => [b.size, `${b.name} · ${b.range}`])) as Record<CleaningSize, string> };
export const sizeHelpers = { ...SIZE_HELPERS, cleaning: Object.fromEntries(CLEANING_BANDS.map(b => [b.size, `max ${b.baths} baths`])) as Record<CleaningSize, string> };
export const vehicleClassLabels = VEHICLE_CLASS_LABELS;
export const allSizes = SIZES;

export const lawnChoiceLabels: Record<LawnChoice, string> = {
  small: 'Small',
  standard: 'Standard',
  large: 'Large',
  over: 'Larger than 12,000 sq ft — request a quote',
};

export const lawnChoiceHelpers: Record<LawnChoice, string> = {
  small: 'up to 3,000 sq ft of lawn',
  standard: '3,000 – 7,000 sq ft of lawn',
  large: '7,000 – 12,000 sq ft of lawn',
  over: 'custom quote — no price online',
};

export function bathroomsToNumber(value: string | null): number {
  if (!value) return 0;
  return parseFloat(value.replace('+', ''));
}

export function bedroomsToNumber(value: string | null): number {
  if (!value) return 0;
  return parseInt(value.replace('+', ''), 10);
}

/** Cleaning size from bedrooms and bathrooms. */
export function sizeForCleaning(bedrooms: string | null, bathrooms: string | null): SizeSelection | null {
  const beds = bedroomsToNumber(bedrooms);
  const baths = bathroomsToNumber(bathrooms);
  if (!beds || !baths) return null;
  return sizeFromBedrooms(beds, baths);
}

/** Lawn size from the by-eye answer. */
export function sizeForLawn(choice: LawnChoice | null): SizeSelection | null {
  if (!choice) return null;
  if (choice === 'over') return 'quote';
  return choice === 'small' ? 1 : choice === 'standard' ? 2 : 3;
}

/**
 * Lawn size once the measured turf area is in play. The by-eye answer and the
 * turf figure encode the same bands; when they disagree the LARGER band wins,
 * which is exactly what the server does — so the price shown is the price
 * charged and a "small yard" answer can't buy a big yard.
 */
export function sizeForLawnReconciled(
  choice: LawnChoice | null,
  turfSqFt: number | null,
): SizeSelection | null {
  const fromChoice = sizeForLawn(choice);
  const fromTurf = turfSqFt ? sizeFromTurfSqFt(turfSqFt) : null;
  if (fromChoice === null && fromTurf === null) return null;
  if (fromChoice === 'quote' || fromTurf === 'quote') return 'quote';
  return Math.max(
    typeof fromChoice === 'number' ? fromChoice : 0,
    typeof fromTurf === 'number' ? fromTurf : 0,
  ) as SizeSelection;
}

/** Car care size from what they drive. */
export function sizeForCarCare(vehicleClass: VehicleClass | null): SizeSelection | null {
  if (!vehicleClass) return null;
  return VEHICLE_CLASS_SIZE[vehicleClass];
}

/** The size in play for a service, given the current answers. */
export function sizeFor(state: ConfigState, service: ServiceType): SizeSelection | null {
  if (service === 'cleaning') {
    if (!state.bathrooms) return null;
    if (state.cleaningRange) return cleaningSizeFromRange(state.cleaningRange, bathroomsToNumber(state.bathrooms));
    if (state.homeSqFt) return sizeFromHomeSqFt(state.homeSqFt, bathroomsToNumber(state.bathrooms));
    return null;
  }
  if (service === 'lawn') return sizeForLawnReconciled(state.lawnChoice, state.turfSqFt);
  return sizeForCarCare(state.vehicleClass);
}


/**
 * True when the plan can't be booked online: any service above size 3, a home
 * over 4,000 sq ft, or turf over 12,000 sq ft. Those go to the quote form.
 */
export function needsQuote(state: ConfigState): boolean {
  if (state.services.some((svc) => sizeFor(state, svc) === 'quote')) return true;
  if (state.services.includes('cleaning') && (state.homeSqFt ?? 0) > 7000) return true;
  if (state.services.includes('lawn') && (state.turfSqFt ?? 0) > LAWN_QUOTE_ABOVE_SQFT) return true;
  return false;
}


/** Kept for older call sites: a quote-sized plan is not purchasable. */
export const hasCustomQuote = needsQuote;

// ---------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------

export const serviceUnits = SERVICE_UNIT;
export const serviceQuantityRules = SERVICE_QUANTITY_RULE;
export const serviceLookupKeys = SERVICE_LOOKUP_KEYS;
export const carWashLookupKeys = CAR_WASH_LOOKUP_KEYS;
export const cadenceFactor = CADENCE_FACTOR;
export const cleaningSurchargeBand = CLEANING_SURCHARGE;
export const lawnSurchargeBand = LAWN_SURCHARGE;
export { lookupKeyFor, perVisitPrice, monthlyPrice, ENTRY_MONTHLY, SHINE_MONTHLY, BILLED_MONTHLY, PER_VISIT_PRICES };

/**
 * The service's headline figure: its lowest MONTHLY BILL.
 * Cleaning $139, lawn $45, car care (Shine Wash) $89 at size 1.
 */
export function getSizePrice(service: ServiceType, size: Size): number {
  if (service === 'cleaning') return CLEANING_MONTHLY[size].monthly;
  if (size > 3) return 0;
  return SIZE_PRICES[service][size as CanonSize];
}

/** Visits performed and billed per month at a cadence. */
export function visitsPerMonth(frequency: Frequency): number {
  return VISITS_PER_MONTH[frequency];
}

/** Per-visit price for the size and cadence in play. */
export function getPerVisitPrice(state: ConfigState, service: ServiceType): number {
  const size = sizeFor(state, service);
  if (!size || size === 'quote') return 0;
  // Per scheduled visit (owner policy): monthly x 12 / visits a year (26 every 2 weeks, 52 weekly).
  const cadence = state.frequencies[service] ?? 'monthly';
  const monthly = service === 'cleaning' ? CLEANING_MONTHLY[size as keyof typeof CLEANING_MONTHLY]?.[cadence] : BILLED_MONTHLY[service]?.[size as CanonSize]?.[cadence];
  return monthly ? Math.round(displayPerVisit(monthly, service === 'detailing' ? null : cadence)) : perVisitPrice(service, size, cadence);
}

/** Cleaning surcharge per visit for the home size answered at checkout. */
export function cleaningSurcharge(state: ConfigState): number {
  if (!state.services.includes('cleaning')) return 0;
  return cleaningSurchargePerVisit(state.homeSqFt);
}

/** Lawn surcharge per visit — set once turf area is confirmed. */
export function lawnSurcharge(state: ConfigState): number {
  if (!state.services.includes('lawn')) return 0;
  return lawnSurchargePerVisit(state.turfSqFt);
}

export function surchargePerVisitFor(state: ConfigState, service: ServiceType): number {
  if (service === 'cleaning') return cleaningSurcharge(state);
  if (service === 'lawn') return lawnSurcharge(state);
  return 0;
}

/** The MONTHLY BILL for one service line — what the card leads with. */
export function getServicePrice(state: ConfigState, service: ServiceType): number {
  const size = sizeFor(state, service);
  if (!size || size === 'quote') return 0;
  const freq = state.frequencies[service] ?? 'monthly';
  return monthlyPrice(service, size, freq, surchargePerVisitFor(state, service));
}


/**
 * RETIRED. The standalone Car Wash Add-On is no longer sold: the only wash in
 * the system is the $0 maintenance wash inside Car Care, and every
 * `wash_*` Stripe price is archived. Always 0.
 */
export function getCarWashPrice(_state: ConfigState): number {
  return 0;
}

/** RETIRED — the standalone Car Wash Add-On cannot be bought. */
export function carWashEligible(_state: ConfigState): boolean {
  return false;
}

/** Car care is Car Care only. */
export function carVariantAvailable(state: ConfigState): boolean {
  return state.services.includes('detailing');
}

/**
 * Sets the mutually-exclusive car variant. Selecting car_detail always wins:
 * it adds the 'detailing' service and clears any Car Wash Add-On. Selecting
 * car_wash removes 'detailing' and turns the Car Wash Add-On on.
 */
export function setCarVariant(state: ConfigState, variant: 'car_wash' | 'car_detail'): ConfigState {
  if (variant === 'car_detail') {
    const services: ServiceType[] = state.services.includes('detailing')
      ? state.services
      : [...state.services, 'detailing'];

    const frequencies = { ...state.frequencies, detailing: state.frequencies.detailing ?? 'monthly' as Frequency };
    return { ...state, carVariant: 'car_detail', services, frequencies, carWashes: null };
  }
  const services = state.services.filter((s) => s !== 'detailing');
  const frequencies = { ...state.frequencies };
  delete frequencies.detailing;
  return { ...state, carVariant: 'car_wash', services, frequencies, carWashes: state.carWashes ?? 1 };
}

/** True once the customer has a live car service (wash or detail) selected. */
export function hasCarService(state: ConfigState): boolean {
  return state.services.includes('detailing') || !!state.carWashes;
}

/**
 * Free premium add-ons each month, earned by bundling. Never a percentage, and
 * never a car wash — the customer picks one add-on from the gift pool.
 */
export function freeAddons(state: ConfigState): number {
  return freeAddonsPerMonth(state.services.length);
}

// One-time add-ons. Size covers the property — add-ons are extra tasks only.
// Exactly nine, three per service: each one every Pro in that service can
// deliver with the kit already required of them. Retired add-ons stay switched
// off in the catalog records and never return here.
// giftEligible = may be picked as the free bundle add-on (the owner's list in addon-catalog).
export const addOnData: Record<string, { name: string; price: number; service: ServiceType; description: string; giftEligible: boolean }> = {
  // House Cleaning
  oven: { name: 'Inside Oven Clean', price: 45, service: 'cleaning', description: 'Deep clean inside your oven', giftEligible: true },
  fridge: { name: 'Inside Fridge Clean', price: 35, service: 'cleaning', description: 'Interior fridge scrub & wipe-down', giftEligible: true },
  interiorWindows: { name: 'Interior Windows', price: 55, service: 'cleaning', description: 'Glass, sills and tracks — priced by home size, from $55', giftEligible: false },

  // Lawn Care
  weed: { name: 'Weed Removal — Garden Beds', price: 45, service: 'lawn', description: 'Manual weed pulling in beds', giftEligible: true },
  leaf: { name: 'Leaf & Debris Cleanup — beds and heavy buildup', price: 55, service: 'lawn', description: 'Beds cleared and heavy leaf buildup removed', giftEligible: true },
  bedEdgeReset: { name: 'Bed Edge Reset', price: 65, service: 'lawn', description: 'Clean vertical edge cut where beds meet turf — mulch stays in, grass stays out', giftEligible: false },

  // Car care
  petHair: { name: 'Pet Hair Removal', price: 45, service: 'detailing', description: 'Thorough pet hair extraction', giftEligible: true },
  interiorProtect: { name: 'Interior Protect & Condition', price: 55, service: 'detailing', description: 'Dash, door panels and seats cleaned and conditioned with UV protection', giftEligible: true },
  clayBarCeramic: { name: 'Clay Bar & Ceramic Coat', price: 95, service: 'detailing', description: 'Clay bar paint decontamination then a ceramic spray coat — about 6 months of protection', giftEligible: false },
};

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

/** Lowest price a service can start at (its size 1). */
export function getServiceStartingPrice(service: ServiceType): number {
  return SIZE_PRICES[service][1];
}

/** The single company-wide entry price, as a monthly figure. */
export function getEntryPriceMonthly(): number {
  return ENTRY_PRICE_MONTHLY;
}

export const defaultBundleFrequency: Record<ServiceType, Frequency> = {
  cleaning: 'biweekly',
  lawn: 'biweekly',
  detailing: 'monthly',
};

export function formatPerVisit(amount: number): string {
  return `$${Number.isInteger(amount) ? amount : amount.toFixed(2)} a visit`;
}

export function formatMonthly(amount: number): string {
  return `$${Number.isInteger(amount) ? amount : amount.toFixed(2)}/mo`;
}

/** How a service's headline price reads on its own — always a monthly bill. */
export function formatSizePrice(service: ServiceType, size: Size): string {
  return formatMonthly(getSizePrice(service, size));
}

/** The plan card's second line: "2 visits a month · $174 a visit". */
export function formatPlanCardDetail(state: ConfigState, service: ServiceType): string {
  const freq = state.frequencies[service] ?? 'monthly';
  if (SERVICE_QUANTITY_RULE[service] === 'always_1') {
    return '2 maintenance washes a month · inside and out';
  }
  const visits = visitsPerMonth(freq);
  const each = getPerVisitPrice(state, service) + surchargePerVisitFor(state, service);
  return `${visits} visit${visits === 1 ? '' : 's'} a month · $${each} a visit`;
}

export function calculatePricing(state: ConfigState) {
  const servicePrices = state.services.map((s) => {
    const size = sizeFor(state, s);
    const freq = state.frequencies[s] ?? 'monthly';
    const surcharge = surchargePerVisitFor(state, s);
    return {
      service: s,
      size,
      unit: SERVICE_UNIT[s],
      /** Per-visit price at this cadence (Shine: its monthly price). */
      sticker: size && size !== 'quote' ? perVisitPrice(s, size, freq) + surcharge : 0,
      surchargePerVisit: surcharge,
      visitsPerMonth: size && size !== 'quote' ? visitsPerMonth(freq) : 0,
      quantity: size && size !== 'quote' ? quantityFor(s, freq) : 0,
      /** The monthly bill for this line — what the customer pays. */
      price: getServicePrice(state, s),
    };
  });


  const servicesSubtotal = servicePrices.reduce((sum, sp) => sum + sp.price, 0);
  const carWashSubtotal = getCarWashPrice(state);

  const addOnsSubtotal = state.addOns.reduce((sum, id) => {
    const addon = addOnData[id];
    return sum + (state.addonPrices?.[id] ?? addon?.price ?? 0);
  }, 0);

  // No percentage discounts exist. Bundling earns one free premium add-on a month.
  const subtotal = servicesSubtotal + carWashSubtotal + addOnsSubtotal;
  const netTotal = subtotal;

  // Florida sales tax stays gated off (see src/lib/florida-tax.ts).
  const taxTriggered =
    FL_SALES_TAX_COLLECTION_ENABLED &&
    cartTriggersFloridaTax((state.addOns ?? []).map((addon_name) => ({ addon_name })));
  const taxPercent = taxTriggered ? FLORIDA_TAX.percentage / 100 : 0;
  const taxAmount = Math.round(netTotal * taxPercent * 100) / 100;
  const total = netTotal + taxAmount;

  return {
    servicePrices,
    subtotal,
    servicesSubtotal,
    carWashSubtotal,
    addOnsSubtotal,
    freeAddons: freeAddons(state),
    servicesTotal: servicesSubtotal,
    addOnsTotal: addOnsSubtotal,
    /** Pre-tax amount. */
    netTotal,
    taxTriggered,
    taxPercentage: taxTriggered ? FLORIDA_TAX.percentage : 0,
    taxAmount,
    firstMonth: total,
    // All selected extras are for the first visit, not recurring membership.
    ongoing: servicesSubtotal + carWashSubtotal,
  };
}

export const VALID_ZIPS = ['33183', '33186', '33156'];

export const frequencyLabels: Record<Frequency, string> = {
  monthly: 'Monthly',
  biweekly: 'Biweekly',
  weekly: 'Weekly',
};

export const frequencyVisitCopy: Record<Frequency, string> = {
  monthly: '1 visit a month',
  biweekly: '2 visits a month',
  weekly: '4 visits a month',
};

export const serviceLabels: Record<ServiceType, string> = SERVICE_NAMES;

export const serviceIcons: Record<ServiceType, string> = {
  cleaning: '🏠',
  lawn: '🌿',
  detailing: '🚗',
};

// localStorage helpers
const STORAGE_KEY = 'tidy_config';

const LEGACY_FIELDS = ['homeSize', 'yardSize', 'vehicleSize', 'homeBand', 'lawnBand', 'vehicleBand', 'lotChoice', 'cornerLot', 'vehicleCount'];

export function loadState(): ConfigState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // SECURITY: never restore sensitive plaintext from localStorage.
      if (parsed.password != null || parsed.address != null || parsed.accessNotes != null) {
        const cleaned = { ...parsed };
        delete cleaned.password;
        delete cleaned.address;
        delete cleaned.accessNotes;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
      }
      // Legacy carts stored retired size tiers and four-band fields. They don't
      // translate to the 1/2/3 sizes, so drop them and re-ask.
      for (const field of LEGACY_FIELDS) delete parsed[field];
      return { ...defaultState, ...parsed, password: '', address: '', accessNotes: '' };
    }
  } catch {}
  return { ...defaultState };
}

export function saveState(state: ConfigState) {
  const safe = { ...state };
  delete (safe as Partial<ConfigState>).password;
  delete (safe as Partial<ConfigState>).address;
  delete (safe as Partial<ConfigState>).accessNotes;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
}

export function clearState() {
  localStorage.removeItem(STORAGE_KEY);
}
