/**
 * Customer Center data: wraps useDashboardData (live subscription, visits, invoices) and the
 * member's founding grant (my_founding). Everything here is read from the account — no
 * sample values. A founding badge shows only when my_founding() returns a grant.
 */
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useDashboardData, type DashboardData } from '@/lib/dashboard-data';
import { useLanguage } from '@/contexts/LanguageContext';
import { hoodFor } from '@/lib/partners';
import { CLEANING_MONTHLY, BILLED_MONTHLY, SHINE_MONTHLY } from '@/lib/pricing-canon';

export type McService = 'cleaning' | 'lawn' | 'detailing';
export type FoundingLine = { service?: string; size?: number; size_tier?: number; cadence?: string; monthly_cents?: number };
export type Founding = { number: number; zip: string; rate_card_version: number; lines: FoundingLine[] };

export const STARTING_PRICE: Record<McService, number> = {
  cleaning: CLEANING_MONTHLY[1].monthly,
  lawn: BILLED_MONTHLY.lawn[1].monthly,
  detailing: SHINE_MONTHLY[1],
};

let foundingCache: Founding | null | undefined;
export function useFounding(enabled: boolean): Founding | null {
  const [f, setF] = useState<Founding | null>(foundingCache ?? null);
  useEffect(() => {
    if (!enabled || foundingCache !== undefined) return;
    let cancelled = false;
    void supabase.rpc('my_founding').then(({ data }) => {
      const grant = (data as unknown as Founding) ?? null;
      foundingCache = grant && typeof grant.number === 'number' ? grant : null;
      if (!cancelled) setF(foundingCache);
    });
    return () => { cancelled = true; };
  }, [enabled]);
  return f;
}

/** The signed-in person's open booking (linked at activation; my_reservation never matches by email alone). */
export type MyReservation = { id: string; status: string; services: string[]; waitlist_services?: string[]; lines: FoundingLine[] & { monthly?: number }[]; monthly_cents: number | null; zip: string | null; street: string | null;
  preferred_day: string | null; preferred_time: string | null; founding: boolean; first_visit_on: string | null; assigned_day: string | null; assigned_window: string | null;
  custom_quote: boolean | null; gift_addons?: string[]; cleaning_selected_size?: string | null; cleaning_bathrooms?: number | null; is_test?: boolean };
let reservationCache: MyReservation | null | undefined;
export function useMyReservation(enabled: boolean): MyReservation | null {
  const [r, setR] = useState<MyReservation | null>(reservationCache ?? null);
  useEffect(() => {
    if (!enabled || reservationCache !== undefined) return;
    let cancelled = false;
    void supabase.rpc('my_reservation' as never).then(({ data }) => {
      const row = (data as unknown as MyReservation) ?? null;
      reservationCache = row && typeof row.id === 'string' ? row : null;
      if (!cancelled) setR(reservationCache);
    });
    return () => { cancelled = true; };
  }, [enabled]);
  return r;
}
/** Measurement (owner brief Jan 1 2027): allowlisted customer events, always for the signed-in person. */
export function logAccountEvent(event: 'first_dashboard_login' | 'dashboard_view' | 'service_viewed' | 'service_add_started' | 'frequency_change_started' | 'schedule_change_requested' | 'customer_care_opened', service?: string | null, meta: Record<string, unknown> = {}) {
  void supabase.rpc('log_account_event' as never, { _event: event, _service: service ?? null, _meta: meta } as never).then(() => {}, () => {});
}

export function useMc() {
  const { language, setLanguage } = useLanguage();
  const es = language === 'es';
  const t = (en: string, esText: string) => (es ? esText : en);
  return { es, t, language, setLanguage };
}

export type McModel = ReturnType<typeof useMemberCenter>;

export function useMemberCenter() {
  const data = useDashboardData();
  const founding = useFounding(data.isAuthed);
  const reservation = useMyReservation(data.isAuthed);
  const model = useMemo(() => buildModel(data, founding, reservation), [data, founding, reservation]);
  return { data, founding, reservation, ...model };
}

function buildModel(data: DashboardData, founding: Founding | null, reservation: MyReservation | null = null) {
  const sub = data.subscription;
  const subServices = (sub?.services ?? []) as string[];
  const foundingServices = (founding?.lines ?? []).map((l) => l.service).filter(Boolean) as string[];
  // Booked, not yet paid: the open reservation is the plan (founding grant first when it carries lines).
  const bookedServices = ((reservation?.services ?? []) as string[]).filter(Boolean);
  const activeServices = new Set<string>(subServices.length ? subServices : foundingServices.length ? foundingServices : bookedServices);
  const reservationLines = (reservation?.lines ?? []) as FoundingLine[];
  const lineCents = (svc: string) => {
    const f = founding?.lines?.find((l) => l.service === svc)?.monthly_cents;
    if (typeof f === 'number') return f;
    const r = reservationLines.find((l) => l.service === svc) as (FoundingLine & { monthly?: number }) | undefined;
    return typeof r?.monthly_cents === 'number' ? r.monthly_cents : typeof r?.monthly === 'number' ? Math.round(r.monthly * 100) : null;
  };
  const monthlyCents = sub?.monthly_total_cents ?? (foundingServices.length ? (founding?.lines ?? []).reduce((s, l) => s + (l.monthly_cents ?? 0), 0) : (reservation?.monthly_cents ?? 0));
  const chargedCents = data.invoices
    .filter((i) => (i as { status?: string }).status === 'paid')
    .reduce((s, i) => s + (((i as { amount_cents?: number }).amount_cents) ?? 0), 0);
  const zip = founding?.zip ?? reservation?.zip ?? (data.profile as { zip?: string } | null)?.zip ?? data.nextVisit?.zip ?? null;
  const hood = hoodFor(zip);
  const cleaningLine = founding?.lines?.find((l) => l.service === 'cleaning') ?? reservationLines.find((l) => l.service === 'cleaning');
  const cleaningSize = cleaningLine?.size ?? cleaningLine?.size_tier ?? null;
  const cadence = (sub?.frequency as string | undefined) ?? cleaningLine?.cadence ?? null;
  // One line per service on the plan: paid plan_lines, else the founding grant, else the open booking.
  const planLines = (Array.isArray((sub as { plan_lines?: unknown } | null)?.plan_lines) ? (sub as unknown as { plan_lines: Array<Record<string, unknown>> }).plan_lines : []);
  const lineOf = (svc: string): { size: number | string | null; cadence: string | null; monthly_cents: number | null } | null => {
    const p = planLines.find((l) => l.service === svc);
    if (p) return { size: (p.size_tier ?? p.size ?? null) as number | null, cadence: (p.cadence ?? (sub?.frequency as string | undefined) ?? null) as string | null, monthly_cents: typeof p.monthly_cents === 'number' ? p.monthly_cents : null };
    const f = founding?.lines?.find((l) => l.service === svc);
    if (f) return { size: f.size ?? f.size_tier ?? null, cadence: f.cadence ?? null, monthly_cents: f.monthly_cents ?? null };
    const r = reservationLines.find((l) => l.service === svc) as (FoundingLine & { monthly?: number }) | undefined;
    if (r) return { size: r.size ?? null, cadence: r.cadence ?? null, monthly_cents: typeof r.monthly_cents === 'number' ? r.monthly_cents : typeof r.monthly === 'number' ? Math.round(r.monthly * 100) : null };
    return activeServices.has(svc) ? { size: null, cadence: (sub?.frequency as string | undefined) ?? null, monthly_cents: activeServices.size === 1 ? (sub?.monthly_total_cents ?? null) : null } : null;
  };
  const cadenceOf = (svc: string) => (sub ? (sub.frequency as string | undefined) ?? null : (founding?.lines?.find((l) => l.service === svc)?.cadence ?? reservationLines.find((l) => l.service === svc)?.cadence ?? null));
  const completed = data.visits.filter((v) => v.status === 'complete');
  return {
    sub,
    activeServices,
    activeCount: activeServices.size,
    monthlyCents,
    chargedCents,
    zip,
    hood,
    cleaningSize,
    cadence,
    completed,
    hasPlan: activeServices.size > 0,
    isPaid: !!sub,
    /** Booked, first visit not yet confirmed/paid. */
    booking: !sub && reservation ? reservation : null,
    lineCents,
    cadenceOf,
    lineOf,
    freeExtrasPerMonth: Number((sub as { free_addons_per_month?: number } | null)?.free_addons_per_month ?? 0),
  };
}

export const svcName = (s: string, es: boolean) =>
  (es ? { cleaning: 'Limpieza del hogar', lawn: 'Cuidado de la grama', detailing: 'Cuidado del carro', car_wash: 'Lavado de carro' } : { cleaning: 'Home cleaning', lawn: 'Lawn care', detailing: 'Car care', car_wash: 'Car wash' } as Record<string, string>)[s] ?? s;

export const cadenceName = (c: string | null, es: boolean) =>
  !c ? '' : (es ? { monthly: 'Mensual', biweekly: 'Cada dos semanas', weekly: 'Semanal' } : { monthly: 'Monthly', biweekly: 'Every two weeks', weekly: 'Weekly' } as Record<string, string>)[c] ?? c;

export const money = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: cents % 100 ? 2 : 0 })}`;

export const svcKey = (s: string): 'home' | 'lawn' | 'car' => (s === 'lawn' ? 'lawn' : s === 'detailing' || s === 'car_wash' ? 'car' : 'home');

export function priceFlowLink(service: McService, zip: string | null, isPaid: boolean) {
  if (isPaid) return '/dashboard/services';
  void service;
  const q = new URLSearchParams({ src: 'dashboard' });
  if (zip) q.set('zip', zip);
  return `/founding?${q.toString()}`;
}
