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

/** Hardscape (driveway, walks, patio/pool deck) grows with lot size. */
export function hardscapeSqft(lot: number): number { return Math.round(450 + lot * 0.12); }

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
  const turf = Math.max(300, Math.round(p.LOT_SIZE - building - hard));
  let confidence = exact ? 0.85 : 0.6;
  if (!building) confidence -= 0.25;
  return { sqft: turf, source: 'parcel', confidence: Math.round(confidence * 100) / 100, evidence: { folio: p.FOLIO, site: p.TRUE_SITE_ADDR, lot_sqft: p.LOT_SIZE, building_footprint_sqft: building, hardscape_sqft: hard } };
}
