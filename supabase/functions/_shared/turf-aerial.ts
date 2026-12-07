// Aerial turf measurement: Miami-Dade parcel outline + the county's own aerial photo, grass vs everything else.
// Public county map services only. Any failure returns null so callers fall back to the formula.
import jpeg from 'npm:jpeg-js@0.4.4';
import { applyTurfCheck, classifyAerial, combineTurf, estimateFromParcel, isCondo, type AerialCover, type Parcel, type Turf, type TurfCheck } from './lawn-measure.ts';

const GIS = 'https://gisweb.miamidade.gov/arcgis/rest/services';
const PARCELS = `${GIS}/MD_LandInformation/MapServer/26/query`;
const AERIAL = `${GIS}/MapCache/MDCImagery/MapServer/export`;
const SR = '2236';            // Florida State Plane East, US feet: pixel areas come out in square feet
const MAX_PX = 640, MIN_FT_PER_PX = 0.5, PAD_FT = 4;

export async function aerialCover(folio: string): Promise<(AerialCover & { ft_per_px: number; imagery: string }) | null> {
  if (!/^\d{13}$/.test(folio)) return null;
  const q = new URL(PARCELS);
  q.search = new URLSearchParams({ where: `FOLIO='${folio}'`, outFields: 'FOLIO', returnGeometry: 'true', outSR: SR, f: 'json' }).toString();
  const pj = await (await fetch(q, { signal: AbortSignal.timeout(10000) })).json();
  const rings = (pj.features?.[0]?.geometry?.rings ?? []) as number[][][];
  if (!rings.length) return null;
  const ring = rings.reduce((a, b) => (b.length > a.length ? b : a));
  const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
  const x0 = Math.min(...xs) - PAD_FT, x1 = Math.max(...xs) + PAD_FT, y0 = Math.min(...ys) - PAD_FT, y1 = Math.max(...ys) + PAD_FT;
  const res = Math.max(MIN_FT_PER_PX, Math.max(x1 - x0, y1 - y0) / MAX_PX);
  const w = Math.max(8, Math.round((x1 - x0) / res)), h = Math.max(8, Math.round((y1 - y0) / res));
  const e = new URL(AERIAL);
  e.search = new URLSearchParams({ bbox: `${x0},${y0},${x1},${y1}`, bboxSR: SR, imageSR: SR, size: `${w},${h}`, format: 'jpg', f: 'image' }).toString();
  const ir = await fetch(e, { signal: AbortSignal.timeout(15000) });
  if (!ir.ok || !(ir.headers.get('content-type') ?? '').includes('image')) return null;
  const img = jpeg.decode(new Uint8Array(await ir.arrayBuffer()), { useTArray: true, maxMemoryUsageInMB: 64 });
  const sx = img.width / (x1 - x0), sy = img.height / (y1 - y0);
  const pxRing = ring.map(([x, y]) => [(x - x0) * sx, (y1 - y) * sy]);
  const cover = classifyAerial(img.data, img.width, img.height, pxRing, 1 / (sx * sy));
  if (cover.parcel_sqft < 400) return null;
  return { ...cover, ft_per_px: Math.round((1 / sx) * 100) / 100, imagery: 'Miami-Dade County aerial (MDCImagery)' };
}

/** One door for every caller: aerial where the photo is usable, county formula otherwise; grass only, leaning low. */
export async function measureTurf(p: Parcel | null, zip: string, exact: boolean, check?: TurfCheck | null): Promise<{ turf: Turf | null; source: 'parcel' | 'zip_median'; evidence: Record<string, unknown> }> {
  const formula = estimateFromParcel(p, zip, exact);
  if (!p || formula.source !== 'parcel') return { turf: { turf_sqft: formula.sqft, low: formula.sqft, high: formula.sqft, method: 'formula', confidence: formula.confidence, ask: false, options: { mostly_grass: formula.sqft, some_patio: formula.sqft, mostly_patio: formula.sqft } }, source: 'zip_median', evidence: formula.evidence };
  if (isCondo(p)) return { turf: null, source: 'parcel', evidence: formula.evidence };
  let cover: Awaited<ReturnType<typeof aerialCover>> = null;
  try { cover = p.FOLIO ? await aerialCover(p.FOLIO) : null; } catch (e) { console.error('[turf-aerial] aerial unavailable', String(e)); }
  const lot = Number(p.LOT_SIZE) || 0, building = Number(formula.evidence.building_footprint_sqft) || 0;
  const turf = applyTurfCheck(combineTurf(formula.sqft, lot, building, exact, cover), check);
  return { turf, source: 'parcel', evidence: { ...formula.evidence, method: turf.method, formula_sqft: formula.sqft, turf_low_sqft: turf.low, turf_high_sqft: turf.high, customer_check: check ?? null, ...(cover ? { aerial_vegetation_sqft: cover.veg_sqft, aerial_shadow_sqft: cover.shadow_sqft, aerial_parcel_sqft: cover.parcel_sqft, aerial_ft_per_px: cover.ft_per_px, imagery: cover.imagery } : {}) } };
}
