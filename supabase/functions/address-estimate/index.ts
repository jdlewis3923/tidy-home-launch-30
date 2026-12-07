// Public: size estimate for a street address from Miami-Dade Property Appraiser records.
// Returns square footage only (living area, estimated turf). Never owner names; nothing is stored here.
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { enforceRateLimit } from '../_shared/rate-limit.ts';
import { estimateFromParcel, isCondo } from '../_shared/lawn-measure.ts';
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
    const turf = condo ? null : estimateFromParcel(p, zip, exact);
    const baths = (Number(p.BATHROOM_COUNT) || 0) + 0.5 * (Number(p.HALF_BATHROOM_COUNT) || 0);
    return jsonResponse({
      ok: true, found: true, exact, source: 'miami_dade_property_appraiser',
      living_sqft: living, baths: baths > 0 ? baths : null,
      turf_sqft: turf && turf.source === 'parcel' ? turf.sqft : null,
      lot_sqft: p.LOT_SIZE ?? null, building_footprint_sqft: turf?.evidence?.building_footprint_sqft ?? null, hardscape_sqft: turf?.evidence?.hardscape_sqft ?? null,
      turf_method: 'lot minus building footprint minus estimated driveway/patio/pool area',
      confidence: turf?.confidence ?? (exact ? 0.85 : 0.6), condo, folio: p.FOLIO ?? null, parcel_url: parcelUrl(p.FOLIO),
    });
  } catch (e) {
    console.error('[address-estimate] lookup failed', String(e));
    return jsonResponse({ ok: true, found: false, error: 'lookup_unavailable' });
  }
});
