// Lawn auto-measure: grass only. County aerial photo inside the parcel outline; county formula as fallback; else ZIP median.
// Called by the reservations trigger (service key) or by an admin with {backfill:true}. Never contacts anyone.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import type { Parcel, TurfCheck } from '../_shared/lawn-measure.ts';
import { measureTurf } from '../_shared/turf-aerial.ts';
import { findParcel } from '../_shared/parcel-lookup.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function measure(id: string) {
  const { data: r } = await db.from('reservations').select('id, street, zip, services, status, size_estimate').eq('id', id).maybeSingle();
  if (!r || !(r.services ?? []).includes('lawn')) return { id, skipped: 'not_lawn' };
  let found: { p: Parcel | null; exact: boolean } = { p: null, exact: false };
  try { if (r.street) found = await findParcel(r.street, r.zip ?? ''); } catch (e) { console.error('parcel lookup failed', String(e)); }
  const answer = (r.size_estimate as { turf_check?: TurfCheck } | null)?.turf_check ?? null;
  const m = await measureTurf(found.p, (r.zip ?? '').slice(0, 5), found.exact, answer);
  const est = { sqft: m.turf?.turf_sqft ?? 500, source: m.source, confidence: m.turf?.confidence ?? 0.4, evidence: m.evidence };
  const link = found.p?.FOLIO ? `https://www.miamidade.gov/Apps/PA/propertysearch/#/?folio=${found.p.FOLIO}` : null;
  const sat = r.street ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${r.street} ${r.zip ?? ''} Miami FL`)}&basemap=satellite` : null;
  const { data, error } = await db.rpc('lawn_auto_verify', { _reservation: id, _sqft: est.sqft, _source: est.source, _confidence: est.confidence, _evidence: { ...est.evidence, parcel_url: link, satellite_url: sat } });
  if (error) throw error;
  return { id, ...est, result: data };
}

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const auth = await requireServiceOrAdmin(req); if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
  const body = await req.json().catch(() => ({}));
  if (body.backfill) {
    const { data } = await db.from('reservations').select('id').contains('services', ['lawn']).is('lawn_verified_at', null).in('status', ['reserved', 'invited']).limit(200);
    const out = []; for (const row of data ?? []) { try { out.push(await measure(row.id)); } catch (e) { out.push({ id: row.id, error: String(e) }); } }
    return jsonResponse({ measured: out.length, results: out });
  }
  if (typeof body.reservation_id !== 'string' || !/^[0-9a-f-]{36}$/.test(body.reservation_id)) return jsonResponse({ error: 'reservation_id required' }, 400);
  try { return jsonResponse(await measure(body.reservation_id)); } catch (e) { return jsonResponse({ error: String(e) }, 500); }
});
