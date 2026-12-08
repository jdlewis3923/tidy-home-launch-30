// Tidy — Add-on catalog (client mirror of public.addon_catalog live rows).
// Cleaning menu set by the owner on Dec 8: flat add-ons, five priced by home size
// (Size 1 is the price already shown; Estate Plus = Estate x 1.5), and a named gift list.
// Stripe is referenced by lookup_key only. Retired add-ons stay switched off in the database.

export type AddonService = 'cleaning' | 'lawn' | 'detailing';

export type Addon = {
  key: string;
  name: string;
  price: number;
  service: AddonService;
  /** Stable Stripe lookup_key. */
  lookupKey: string;
  /** Lucide icon name */
  icon: string;
  /** Items that "feel one-time" — pushed to bottom if bought in last 60 days */
  oneTimeFeel?: boolean;
  /** May be picked as the free monthly bundle add-on (the owner's list). */
  giftEligible: boolean;
  /** Member price by home size: Size 1, Size 2, Size 3, Estate. `price` is Size 1. */
  sizePrices?: [number, number, number, number];
  /** Short qualifier shown after the name, e.g. "one load". */
  detail?: string;
};

/** Estate Plus pays and charges 1.5x the Estate amount on sized add-ons. */
export const ESTATE_PLUS_ADDON_MULTIPLIER = 1.5;
/** Member price for a home size (1-5); no size means the "from" price (Size 1). */
export function addonPriceForSize(addon: Addon, size?: number | null): number {
  if (!addon.sizePrices || !size || size <= 1) return addon.price;
  return size >= 5 ? addon.sizePrices[3] * ESTATE_PLUS_ADDON_MULTIPLIER : addon.sizePrices[size - 1];
}
/** Pro pay is 40% of the member price, gifts included. */
export const ADDON_PRO_PAY_PCT = 40;
export const addonProPay = (addon: Addon, size?: number | null) => addonPriceForSize(addon, size) * ADDON_PRO_PAY_PCT / 100;
/** Marketing pages show sized add-ons as "from $X" (Size 1). */
export const addonPriceLabel = (addon: Addon, es = false) => `${addon.sizePrices ? (es ? 'desde ' : 'from ') : ''}$${addon.price}`;

export const ADDON_CATALOG: Addon[] = [
  // Cleaning — flat
  { key: 'inside_oven_clean',       name: 'Inside Oven Clean',       price: 45, service: 'cleaning', lookupKey: 'addon_inside_oven',      icon: 'Flame',        giftEligible: true },
  { key: 'inside_fridge_clean',     name: 'Inside Fridge Clean',     price: 35, service: 'cleaning', lookupKey: 'addon_inside_fridge',    icon: 'Refrigerator', giftEligible: true },
  { key: 'inside_kitchen_cabinets', name: 'Inside Kitchen Cabinets', price: 50, service: 'cleaning', lookupKey: 'addon_kitchen_cabinets', icon: 'Archive',      giftEligible: true },
  // Cleaning — by home size
  { key: 'interior_windows',     name: 'Interior Windows',             price: 55, sizePrices: [55, 75, 100, 140], service: 'cleaning', lookupKey: 'addon_interior_windows', icon: 'PanelTop',   giftEligible: false, detail: 'glass, sills, tracks' },
  { key: 'blinds_shutters',      name: 'Blinds, Slat by Slat',         price: 55, sizePrices: [55, 70, 90, 125],  service: 'cleaning', lookupKey: 'addon_blinds_shutters',  icon: 'Blinds',     giftEligible: false },
  { key: 'deep_baseboard_scrub', name: 'Deep Baseboard Scrub',         price: 35, sizePrices: [35, 45, 60, 85],   service: 'cleaning', lookupKey: 'addon_deep_baseboard',   icon: 'Ruler',      giftEligible: true },
  { key: 'wall_door_spots',      name: 'Walls & Doors Full Wipe',      price: 45, sizePrices: [45, 60, 80, 110],  service: 'cleaning', lookupKey: 'addon_wall_door_spots',  icon: 'Paintbrush', giftEligible: false },
  { key: 'fans_fixtures',        name: 'Light Fixtures, Inside & Out', price: 45, sizePrices: [45, 55, 70, 95],   service: 'cleaning', lookupKey: 'addon_fans_fixtures',    icon: 'Lightbulb',  giftEligible: false },
  // Cleaning — flat
  { key: 'linen_bed_making',    name: 'Linen Wash & Dry',             price: 25, service: 'cleaning', lookupKey: 'addon_linen_bed_making', icon: 'BedDouble',      giftEligible: true, detail: 'wash, dry, remake one bed' },
  { key: 'laundry_wdf',         name: 'Laundry: Wash, Dry & Fold',    price: 30, service: 'cleaning', lookupKey: 'addon_laundry_wdf',      icon: 'WashingMachine', giftEligible: true, detail: 'one load' },
  { key: 'dishes_sink_load',    name: 'Dishes: Wash, Dry & Put Away', price: 25, service: 'cleaning', lookupKey: 'addon_dishes_sink_load', icon: 'Utensils',       giftEligible: true, detail: 'one sink load' },
  { key: 'tile_grout_scrub',    name: 'Tile & Grout Scrub',           price: 45, service: 'cleaning', lookupKey: 'addon_tile_grout',       icon: 'Grid3x3',        giftEligible: true, detail: 'one bathroom' },
  { key: 'patio_lanai_furniture', name: 'Patio, Lanai & Furniture',   price: 55, service: 'cleaning', lookupKey: 'addon_patio_lanai',      icon: 'Armchair',       giftEligible: false },
  { key: 'garage_sweep_tidy',   name: 'Garage Sweep & Tidy',          price: 65, service: 'cleaning', lookupKey: 'addon_garage_sweep',     icon: 'Warehouse',      giftEligible: false },
  { key: 'pantry_closet',       name: 'Pantry or Closet (per area)',  price: 75, service: 'cleaning', lookupKey: 'addon_pantry_closet',    icon: 'PackageOpen',    giftEligible: false },
  // Lawn
  { key: 'weed_removal',        name: 'Weed Removal — Garden Beds', price: 45, service: 'lawn', lookupKey: 'addon_weed_removal',  icon: 'Sprout',   giftEligible: true },
  { key: 'leaf_debris_cleanup', name: 'Leaf & Debris Cleanup — beds and heavy buildup', price: 55, service: 'lawn', lookupKey: 'addon_leaf_debris',   icon: 'Leaf',     giftEligible: true },
  { key: 'bed_edge_reset',      name: 'Bed Edge Reset',             price: 65, service: 'lawn', lookupKey: 'addon_bed_edge_reset', icon: 'Scissors', giftEligible: false },
  { key: 'exterior_windows_screens', name: 'Exterior Windows & Screens', price: 85, service: 'lawn', lookupKey: 'addon_exterior_windows_screens', icon: 'AppWindow', giftEligible: false },
  { key: 'driveway_pressure_wash',   name: 'Driveway Pressure Wash',     price: 150, service: 'lawn', lookupKey: 'addon_driveway_pressure_wash', icon: 'Droplets', oneTimeFeel: true, giftEligible: false },
  // Car care
  { key: 'pet_hair_removal',           name: 'Pet Hair Removal',             price: 45, service: 'detailing', lookupKey: 'addon_pet_hair',               icon: 'Dog',         giftEligible: true },
  { key: 'interior_protect_condition', name: 'Interior Protect & Condition', price: 55, service: 'detailing', lookupKey: 'addon_interior_protect',       icon: 'ShieldCheck', giftEligible: true },
  { key: 'headlight_restoration',      name: 'Headlight Restoration',        price: 79, service: 'detailing', lookupKey: 'addon_headlight_restoration', icon: 'Lightbulb', oneTimeFeel: true, giftEligible: false },
  { key: 'clay_bar_ceramic_coat',      name: 'Clay Bar & Ceramic Coat',      price: 95, service: 'detailing', lookupKey: 'addon_clay_bar_ceramic_coat', icon: 'Sparkles', oneTimeFeel: true, giftEligible: false },
];

/** The pool the free monthly add-on for bundled plans is picked from. */
export const GIFT_ELIGIBLE_ADDONS = ADDON_CATALOG.filter((a) => a.giftEligible);

export const SERVICE_LABELS: Record<AddonService, string> = {
  cleaning: 'Cleaning',
  lawn: 'Lawn',
  detailing: 'Detailing',
};

export function addonsForServices(services: AddonService[]): Record<AddonService, Addon[]> {
  const map = {} as Record<AddonService, Addon[]>;
  for (const s of services) {
    map[s] = ADDON_CATALOG.filter(a => a.service === s);
  }
  return map;
}
