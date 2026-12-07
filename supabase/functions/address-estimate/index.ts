// Public: size estimate for a street address from Miami-Dade Property Appraiser records.
// Returns square footage only (living area, cuttable turf from the county aerial photo, formula as fallback). Never owner names; nothing is stored here.
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { enforceRateLimit } from '../_shared/rate-limit.ts';
import { isCondo } from '../_shared/lawn-measure.ts';
import { measureTurf } from '../_shared/turf-aerial.ts';
import { findParcel, parcelUrl } from '../_shared/parcel-lookup.ts';

const Body = z.object({ street: z.string().trim().min(5).max(120), zip: z.string().regex(/^(33156|33183|33186)$/) });

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
  const limited = await enforceRateLimit(req, { bucket: 'address-estimate', limit: 20, windowSeconds: 3600 });
  if (limited) return limited;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ ok: false, error: parsed.error.flatten().fieldErrors }, 400);
  const { street, zip } = parsed.data;
  try {
    const { p, exact } = await findParcel(street, zip);
    if (!p) return jsonResponse({ ok: true, found: false });
    const condo = isCondo(p);
    const living = Number(p.BUILDING_HEATED_AREA) > 0 ? Number(p.BUILDING_HEATED_AREA) : Number(p.BUILDING_ACTUAL_AREA) > 0 ? Number(p.BUILDING_ACTUAL_AREA) : null;
    const m = condo ? null : await measureTurf(p, zip, exact);
    const turf = m?.source === 'parcel' ? m.turf : null;
    const baths = (Number(p.BATHROOM_COUNT) || 0) + 0.5 * (Number(p.HALF_BATHROOM_COUNT) || 0);
    return jsonResponse({
      ok: true, found: true, exact, source: 'miami_dade_property_appraiser',
      living_sqft: living, baths: baths > 0 ? baths : null,
      turf_sqft: turf?.turf_sqft ?? null, turf_method: turf?.method ?? null, turf_confidence: turf?.confidence ?? null,
      turf_low_sqft: turf?.low ?? null, turf_high_sqft: turf?.high ?? null, turf_ask: !!turf?.ask, turf_options: turf?.options ?? null,
      lot_sqft: p.LOT_SIZE ?? null, building_footprint_sqft: m?.evidence?.building_footprint_sqft ?? null,
      confidence: exact ? 0.85 : 0.6, condo, folio: p.FOLIO ?? null, parcel_url: parcelUrl(p.FOLIO),
    });
  } catch (e) {
    console.error('[address-estimate] lookup failed', String(e));
    return jsonResponse({ ok: true, found: false, error: 'lookup_unavailable' });
  }
});
