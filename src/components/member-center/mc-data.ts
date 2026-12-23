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
  const model = useMemo(() => buildModel(data, founding), [data, founding]);
  return { data, founding, ...model };
}

function buildModel(data: DashboardData, founding: Founding | null) {
  const sub = data.subscription;
  const subServices = (sub?.services ?? []) as string[];
  const foundingServices = (founding?.lines ?? []).map((l) => l.service).filter(Boolean) as string[];
  const activeServices = new Set<string>(subServices.length ? subServices : foundingServices);
  const monthlyCents = sub?.monthly_total_cents ?? (founding?.lines ?? []).reduce((s, l) => s + (l.monthly_cents ?? 0), 0);
  const chargedCents = data.invoices
    .filter((i) => (i as { status?: string }).status === 'paid')
    .reduce((s, i) => s + (((i as { amount_cents?: number }).amount_cents) ?? 0), 0);
  const zip = founding?.zip ?? (data.profile as { zip?: string } | null)?.zip ?? data.nextVisit?.zip ?? null;
  const hood = hoodFor(zip);
  const cleaningLine = founding?.lines?.find((l) => l.service === 'cleaning');
  const cleaningSize = cleaningLine?.size ?? cleaningLine?.size_tier ?? null;
  const cadence = (sub?.frequency as string | undefined) ?? cleaningLine?.cadence ?? null;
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
