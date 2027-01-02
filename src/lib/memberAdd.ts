/**
 * Adding a service from the Customer Center (owner brief Jan 1 2027).
 * A booked (not yet paid) member adds a service through the same /founding price flow, so prices come only from
 * the pricing canon and scope rules stay in one place. The link keeps every service already booked, with its size
 * and frequency, because a /founding booking replaces the services on the person's open reservation.
 * Their name, email, phone and address travel in this tab's sessionStorage, never in the URL.
 */
import { buildFoundingLink, type FoundingLink, type LinkService } from './foundingLink';
import type { CanonCadence, CanonSize, CleaningSize } from './pricing-canon';

export const MEMBER_PREFILL_KEY = 'tidy.member.prefill';
export const MEMBER_ADD_SRC = 'dashboard_add';

export type BookedLine = { service?: string; size?: number | string | null; cadence?: string | null };
export type BookedPlan = { zip: string; services: string[]; lines: BookedLine[]; cleaning_selected_size?: string | number | null; cleaning_bathrooms?: number | string | null };
export type MemberPrefill = { name?: string; email?: string; phone?: string; street?: string; sms?: boolean };

const CAD = ['monthly', 'biweekly', 'weekly'];
const s3 = (v: unknown): CanonSize | undefined => (['1', '2', '3'].includes(String(v)) ? (Number(v) as CanonSize) : undefined);

/** /founding link with the booked services (sizes, frequencies) plus `add` (none = change the booking). Pure: tested in member-add.test.ts. */
export function addServiceLink(plan: BookedPlan, add: LinkService | null, origin = ''): string {
  const booked = (plan.services as LinkService[]).filter((x) => ['cleaning', 'lawn', 'detailing'].includes(x));
  const services = Array.from(new Set(add ? [...booked, add] : booked));
  const line = (svc: string) => plan.lines.find((l) => l.service === svc);
  const cadence: FoundingLink['cadence'] = {};
  for (const svc of ['cleaning', 'lawn'] as const) { const c = line(svc)?.cadence; if (c && CAD.includes(c)) cadence[svc] = c as CanonCadence; }
  const sel = plan.cleaning_selected_size;
  const cleaningRange: FoundingLink['cleaningRange'] = sel === 'custom' || sel === 'quote' ? 'quote' : Number(sel) >= 1 ? (Number(sel) as CleaningSize) : undefined;
  const lawnSize = line('lawn')?.size;
  const link: FoundingLink = {
    zip: plan.zip, services, cadence,
    cleaningRange: services.includes('cleaning') && add !== 'cleaning' ? cleaningRange : undefined,
    baths: plan.cleaning_bathrooms != null && add !== 'cleaning' ? String(plan.cleaning_bathrooms) : undefined,
    lawn: add !== 'lawn' ? (lawnSize === 'quote' ? 'quote' : s3(lawnSize)) : undefined,
    car: add !== 'detailing' ? s3(line('detailing')?.size) : undefined,
  };
  return buildFoundingLink(origin, link, MEMBER_ADD_SRC);
}

export function storeMemberPrefill(p: MemberPrefill) {
  try { sessionStorage.setItem(MEMBER_PREFILL_KEY, JSON.stringify(p)); } catch { /* private mode: the form simply asks */ }
}
