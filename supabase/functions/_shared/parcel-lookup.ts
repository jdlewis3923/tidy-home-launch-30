// Miami-Dade Property Appraiser parcel lookup by street + ZIP. Public record fields only; never owner names.
import { normalizeStreet, type Parcel } from './lawn-measure.ts';

const PA = 'https://gisweb.miamidade.gov/arcgis/rest/services/MD_LandInformation/MapServer/24/query';
const FIELDS = 'FOLIO,TRUE_SITE_ADDR,LOT_SIZE,BUILDING_BASE_AREA,BUILDING_ACTUAL_AREA,BUILDING_HEATED_AREA,BATHROOM_COUNT,HALF_BATHROOM_COUNT,BEDROOM_COUNT,FLOOR_COUNT,CONDO_FLAG,DOR_DESC';

export type CountyParcel = Parcel & { BUILDING_HEATED_AREA?: number | null; BATHROOM_COUNT?: number | null; HALF_BATHROOM_COUNT?: number | null; BEDROOM_COUNT?: number | null };

export async function findParcel(street: string, zip: string): Promise<{ p: CountyParcel | null; exact: boolean }> {
  const norm = normalizeStreet(street).replace(/[^A-Z0-9 ]/g, '');
  const z = zip.replace(/\D/g, '').slice(0, 5);
  if (!norm || !/^\d/.test(norm) || z.length !== 5) return { p: null, exact: false };
  const q = async (where: string) => {
    const u = new URL(PA);
    u.search = new URLSearchParams({ where, outFields: FIELDS, returnGeometry: 'false', resultRecordCount: '5', f: 'json' }).toString();
    const r = await fetch(u, { signal: AbortSignal.timeout(12000) });
    const j = await r.json();
    return ((j.features ?? []) as { attributes: CountyParcel }[]).map(f => f.attributes);
  };
  const exact = await q(`TRUE_SITE_ADDR = '${norm}' AND TRUE_SITE_ZIP_CODE LIKE '${z}%'`);
  if (exact.length) return { p: exact[0], exact: exact.length === 1 };
  const num = norm.split(' ')[0];
  const loose = await q(`TRUE_SITE_ADDR LIKE '${num} %' AND TRUE_SITE_ZIP_CODE LIKE '${z}%' AND TRUE_SITE_ADDR LIKE '%${norm.split(' ').slice(1, 3).join(' ')}%'`);
  return { p: loose[0] ?? null, exact: false };
}

export const parcelUrl = (folio?: string | null) => folio ? `https://www.miamidade.gov/Apps/PA/propertysearch/#/?folio=${folio}` : null;
