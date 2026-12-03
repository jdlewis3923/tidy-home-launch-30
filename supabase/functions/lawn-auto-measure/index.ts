// Lawn auto-measure: county parcel (lot − building footprint − estimated hardscape), else ZIP median.
// Called by the reservations trigger (service key) or by an admin with {backfill:true}. Never contacts anyone.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { estimateFromParcel, normalizeStreet, type Parcel } from '../_shared/lawn-measure.ts';

const PA = 'https://gisweb.miamidade.gov/arcgis/rest/services/MD_LandInformation/MapServer/24/query';
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function findParcel(street: string, zip: string): Promise<{ p: Parcel | null; exact: boolean }> {
  const norm = normalizeStreet(street).replace(/'/g, "''");
  const q = async (where: string) => {
    const u = new URL(PA);
    u.search = new URLSearchParams({ where, outFields: 'FOLIO,TRUE_SITE_ADDR,LOT_SIZE,BUILDING_BASE_AREA,BUILDING_ACTUAL_AREA,FLOOR_COUNT,CONDO_FLAG,DOR_DESC', returnGeometry: 'false', resultRecordCount: '5', f: 'json' }).toString();
    const r = await fetch(u, { signal: AbortSignal.timeout(12000) });
    const j = await r.json();
    return ((j.features ?? []) as { attributes: Parcel }[]).map(f => f.attributes);
  };
  const z = zip.replace(/\D/g, '').slice(0, 5);
  const exact = await q(`TRUE_SITE_ADDR = '${norm}' AND TRUE_SITE_ZIP_CODE LIKE '${z}%'`);
  if (exact.length) return { p: exact[0], exact: exact.length === 1 };
  const num = norm.split(' ')[0];
  const loose = await q(`TRUE_SITE_ADDR LIKE '${num} %' AND TRUE_SITE_ZIP_CODE LIKE '${z}%' AND TRUE_SITE_ADDR LIKE '%${norm.split(' ').slice(1, 3).join(' ')}%'`);
  return { p: loose[0] ?? null, exact: false };
}

async function measure(id: string) {
  const { data: r } = await db.from('reservations').select('id, street, zip, services, status').eq('id', id).maybeSingle();
  if (!r || !(r.services ?? []).includes('lawn')) return { id, skipped: 'not_lawn' };
  let found: { p: Parcel | null; exact: boolean } = { p: null, exact: false };
  try { if (r.street) found = await findParcel(r.street, r.zip ?? ''); } catch (e) { console.error('parcel lookup failed', String(e)); }
  const est = estimateFromParcel(found.p, (r.zip ?? '').slice(0, 5), found.exact);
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
