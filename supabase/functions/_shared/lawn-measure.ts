// Pure lawn auto-measure rules (no I/O) — tested in src/test/lawn-measure.test.ts.
export type Parcel = { LOT_SIZE?: number | null; BUILDING_BASE_AREA?: number | null; BUILDING_ACTUAL_AREA?: number | null; FLOOR_COUNT?: number | null; CONDO_FLAG?: string | null; DOR_DESC?: string | null; FOLIO?: string | null; TRUE_SITE_ADDR?: string | null };
export type Estimate = { sqft: number; source: 'parcel' | 'zip_median'; confidence: number; evidence: Record<string, unknown> };

/** Typical turf for an unknown home, by ZIP (owner-adjustable later). */
export const ZIP_MEDIAN_TURF: Record<string, number> = { '33156': 9000, '33183': 3500, '33186': 3500 };
const DEFAULT_MEDIAN = 4000;

const DIRS: Record<string, string> = { SOUTHWEST: 'SW', NORTHWEST: 'NW', SOUTHEAST: 'SE', NORTHEAST: 'NE', NORTH: 'N', SOUTH: 'S', EAST: 'E', WEST: 'W' };
const TYPES: Record<string, string> = { AVENUE: 'AVE', STREET: 'ST', ST: 'ST', TERRACE: 'TER', TERR: 'TER', COURT: 'CT', ROAD: 'RD', DRIVE: 'DR', PLACE: 'PL', LANE: 'LN', CIRCLE: 'CIR', BOULEVARD: 'BLVD', WAY: 'WAY', PARKWAY: 'PKWY' };

/** "7700 S.W. 120th Street, Apt 2" → "7700 SW 120 ST" (Property Appraiser format). */
export function normalizeStreet(raw: string): string {
  let s = raw.toUpperCase().split(/,|\s#|\sAPT\b|\sUNIT\b/)[0].replace(/\./g, '').replace(/\s+/g, ' ').trim();
  s = s.replace(/\bS ?W\b/g, 'SW').replace(/\bN ?W\b/g, 'NW').replace(/\bS ?E\b/g, 'SE').replace(/\bN ?E\b/g, 'NE');
  s = s.replace(/\b(\d+)(ST|ND|RD|TH)\b/g, '$1');
  return s.split(' ').map(w => DIRS[w] ?? TYPES[w] ?? w).join(' ');
}

/** Hardscape (driveway, walks, patio/lanai/pool deck, pool) grows with lot size. */
export function hardscapeSqft(lot: number): number { return Math.round(450 + lot * 0.12); }
/** Share of the remaining open ground assumed to be beds, mulch/rock, sheds or artificial turf (never mowed). */
export const BEDS_SHARE = 0.15;

export function isCondo(p: Parcel): boolean {
  return (p.CONDO_FLAG ?? '').toUpperCase() === 'Y' || /CONDO/i.test(p.DOR_DESC ?? '');
}

export function estimateFromParcel(p: Parcel | null, zip: string, exact: boolean): Estimate {
  const median = ZIP_MEDIAN_TURF[zip] ?? DEFAULT_MEDIAN;
  if (!p || !p.LOT_SIZE || p.LOT_SIZE <= 0) return { sqft: median, source: 'zip_median', confidence: 0.3, evidence: { reason: p ? 'no_lot_size' : 'parcel_not_found', zip } };
  if (isCondo(p)) return { sqft: 500, source: 'parcel', confidence: 0.4, evidence: { reason: 'condo', folio: p.FOLIO, dor: p.DOR_DESC } };
  const floors = Math.max(1, p.FLOOR_COUNT ?? 1);
  const building = p.BUILDING_BASE_AREA && p.BUILDING_BASE_AREA > 0 ? p.BUILDING_BASE_AREA : Math.round((p.BUILDING_ACTUAL_AREA ?? 0) / floors);
  const hard = hardscapeSqft(p.LOT_SIZE);
  const beds = Math.round(Math.max(0, p.LOT_SIZE - building - hard) * BEDS_SHARE);
  const turf = Math.max(300, Math.round(p.LOT_SIZE - building - hard - beds));
  // The formula never sees the yard, so it is never trusted on its own (always reviewed / customer-checked).
  let confidence = exact ? 0.6 : 0.5;
  if (!building) confidence -= 0.2;
  return { sqft: turf, source: 'parcel', confidence: Math.round(confidence * 100) / 100, evidence: { method: 'formula', folio: p.FOLIO, site: p.TRUE_SITE_ADDR, lot_sqft: p.LOT_SIZE, building_footprint_sqft: building, hardscape_sqft: hard, beds_sqft: beds } };
}

// ───── Aerial turf (vegetation segmentation of the county aerial photo inside the parcel outline) ─────
export type AerialCover = { veg_sqft: number; shadow_sqft: number; parcel_sqft: number };
export type TurfCheck = 'mostly_grass' | 'some_patio' | 'mostly_patio';
export type Turf = { turf_sqft: number; low: number; high: number; method: 'aerial' | 'formula'; confidence: number; ask: boolean; options: Record<TurfCheck, number> };
export const TURF_ASK_BELOW = 0.7;
const band = (sqft: number) => sqft <= 3000 ? 1 : sqft <= 7000 ? 2 : sqft <= 12000 ? 3 : 4;

/** Even-odd point-in-polygon; ring in pixel coordinates. */
export function inRing(x: number, y: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Green vegetation: excess-green index over the pixel, and green the strongest channel. */
export const isVegetation = (r: number, g: number, b: number) => g > r && g > b && (2 * g - r - b) / (r + g + b + 1) > 0.06;
export const isShadow = (r: number, g: number, b: number) => (r + g + b) / 3 < 45;

/** Counts vegetation and deep-shadow pixels inside the parcel. Hard surfaces, roofs, pools and bare ground count as neither. */
export function classifyAerial(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number, ring: number[][], pixelSqft: number): AerialCover {
  let veg = 0, shadow = 0, inside = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!inRing(x + 0.5, y + 0.5, ring)) continue;
    inside++;
    const i = (y * width + x) * 4, r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    if (isShadow(r, g, b)) shadow++; else if (isVegetation(r, g, b)) veg++;
  }
  return { veg_sqft: Math.round(veg * pixelSqft), shadow_sqft: Math.round(shadow * pixelSqft), parcel_sqft: Math.round(inside * pixelSqft) };
}

/**
 * Cuttable turf, leaning low. Aerial: only visible vegetation counts (low); deep shadow may hide more (high),
 * and neither may exceed the county formula. Without a usable photo the formula stands, at low confidence.
 */
export function combineTurf(formulaSqft: number, lot: number, building: number, exact: boolean, aerial?: AerialCover | null): Turf {
  const cap = Math.max(0, Math.round(formulaSqft));
  let low = cap, high = cap, method: Turf['method'] = 'formula', confidence = exact ? 0.6 : 0.5;
  if (aerial && aerial.parcel_sqft > 0 && lot > 0) {
    const scale = Math.min(1, lot / aerial.parcel_sqft);            // county lot size wins when the outline is larger
    const open = Math.max(0, lot - building);
    const veg = Math.min(open, Math.round(aerial.veg_sqft * scale));
    const hidden = Math.min(open, Math.round(aerial.shadow_sqft * scale));
    low = Math.min(cap, veg); high = Math.min(cap, veg + hidden); method = 'aerial';
    const uncertain = veg + hidden > 0 ? hidden / (veg + hidden) : 1;
    confidence = 0.9 - 0.4 * uncertain - (exact ? 0 : 0.2);
    const sameBand = band(Math.max(low, 1)) === band(Math.max(high, 1));
    if (exact && sameBand && veg >= 150) confidence = Math.max(confidence, 0.8); // every reading lands in the same size
    if (!sameBand) confidence = Math.min(confidence, 0.65);            // shade could change the size: ask
    if (veg < 150) confidence = Math.min(confidence, 0.5);            // almost no visible grass: ask
  }
  low = Math.max(150, low); high = Math.max(low, high);
  confidence = Math.round(Math.min(0.95, Math.max(0.3, confidence)) * 100) / 100;
  const options = { mostly_grass: high, some_patio: Math.min(low, Math.round(high * 0.7)), mostly_patio: Math.max(150, Math.min(Math.round(low * 0.5), Math.round(high * 0.35))) };
  return { turf_sqft: low, low, high, method, confidence, ask: confidence < TURF_ASK_BELOW, options };
}
/** The customer's quick check moves the estimate inside its own range, never above it. */
export function applyTurfCheck(t: Turf, answer: TurfCheck | null | undefined): Turf {
  if (!answer || !(answer in t.options)) return t;
  return { ...t, turf_sqft: t.options[answer], confidence: Math.max(t.confidence, 0.7), ask: false };
}
