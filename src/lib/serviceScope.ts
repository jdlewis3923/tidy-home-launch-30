// Service scope — read-only client for public.service_scope (the one source of
// truth). This file holds NO scope text; it only fetches and groups rows.
import { UTILITY_USE } from "./utility-use";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type ScopeService = "cleaning" | "cleaning_deep_clean" | "lawn" | "car_wash" | "car_detail";
export type ScopeSection = "included" | "not_included" | "add_on" | "customer_must" | "notice";
/** One checkbox per bought service. */
export type ScopeGroup = "cleaning" | "lawn" | "car_care" | "car_wash_addon";

export interface ScopeRow {
  id: string;
  service: ScopeService;
  section: ScopeSection;
  text_en: string;
  text_es: string;
  group_en: string | null;
  group_es: string | null;
  notice_key: string | null;
  addon_key: string | null;
  sort_order: number;
  scope_version: number;
  active: boolean;
  updated_at?: string;
}

export const GROUP_SCOPES: Record<ScopeGroup, ScopeService[]> = {
  cleaning: ["cleaning", "cleaning_deep_clean"],
  lawn: ["lawn"],
  car_care: ["car_wash", "car_detail"],
  car_wash_addon: ["car_wash"],
};
export const isCarGroup = (g: ScopeGroup) => g === "car_care" || g === "car_wash_addon";

export const GROUP_NAME: Record<ScopeGroup, [string, string]> = {
  cleaning: ["House Cleaning", "Limpieza del hogar"],
  lawn: ["Lawn Care", "Cuidado de la grama"],
  car_care: ["Car Care", "Cuidado del carro"],
  car_wash_addon: ["the Car Wash Add-On", "el lavado del carro adicional"],
};
export const SCOPE_TITLE: Record<ScopeService, [string, string]> = {
  cleaning: ["Standard visit", "Visita estándar"],
  cleaning_deep_clean: ["Quarterly deep clean", "Limpieza profunda trimestral"],
  lawn: ["Every visit", "Cada visita"],
  car_wash: ["Maintenance wash — exterior wash plus interior clean (not a detail)", "Lavado de mantenimiento — lavado exterior más limpieza interior (no es un detallado)"],
  car_detail: ["Full detail — twice a year", "Detallado completo — dos veces al año"],
};

/** Plan service keys (cleaning | lawn | detailing) + car wash add-on → groups. */
export function groupsFor(services: string[], carWashAddon = false): ScopeGroup[] {
  const out = new Set<ScopeGroup>();
  for (const s of services) {
    if (s === "cleaning") out.add("cleaning");
    else if (s === "lawn") out.add("lawn");
    else if (s === "detailing") out.add("car_care");
  }
  if (carWashAddon && !out.has("car_care")) out.add("car_wash_addon");
  return [...out];
}

export function visitScopes(serviceType: string | null | undefined, visitKind: string | null | undefined): ScopeService[] {
  if (serviceType === "cleaning") return visitKind === "deep_clean" ? ["cleaning", "cleaning_deep_clean"] : ["cleaning"];
  if (serviceType === "lawn") return ["lawn"];
  if (serviceType === "detailing" || visitKind === "car_wash") return visitKind === "full_detail" ? ["car_wash", "car_detail"] : ["car_wash"];
  return [];
}

/** Active scope rows (current version) for everything. Cached. */
export function useServiceScope() {
  return useQuery({
    queryKey: ["service_scope", "active"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("service_scope")
        .select("id, service, section, text_en, text_es, group_en, group_es, notice_key, addon_key, sort_order, scope_version, active, updated_at")
        .eq("active", true)
        .order("sort_order");
      if (error) throw error;
      return (data ?? []) as ScopeRow[];
    },
  });
}

/** Rows at a specific version per service (members held to an older accepted version). */
export function useScopeAtVersions(versions: Partial<Record<ScopeService, number>> | null) {
  return useQuery({
    queryKey: ["service_scope", "versions", versions],
    enabled: !!versions,
    queryFn: async () => {
      const out: ScopeRow[] = [];
      for (const [svc, v] of Object.entries(versions ?? {})) {
        const { data } = await supabase
          .from("service_scope")
          .select("id, service, section, text_en, text_es, group_en, group_es, notice_key, addon_key, sort_order, scope_version, active")
          .eq("service", svc).eq("scope_version", v as number).order("sort_order");
        let found = (data ?? []) as ScopeRow[];
        // Superseded versions live in the admin-only archive; everyone else sees the current list.
        if (!found.length) {
          const current = await supabase.from("service_scope")
            .select("id, service, section, text_en, text_es, group_en, group_es, notice_key, addon_key, sort_order, scope_version, active")
            .eq("service", svc).eq("active", true).order("sort_order");
          found = (current.data ?? []) as ScopeRow[];
        }
        out.push(...found);
      }
      return out;
    },
  });
}

/** Owner's line under the Included list on the service pages (Dec 8). */
export const SCOPE_HEADLINE: Partial<Record<ScopeService, [string, string]>> = {
  cleaning: ["Everything you'd expect from a clean home. Add-ons are for the extras.", "Todo lo que esperas de una casa limpia. Los adicionales son para lo extra."],
  lawn: ["Mowed, edged, trimmed and blown clean, every visit.", "Cortada, bordeada, recortada y soplada, en cada visita."],
};

export const txt = (r: { text_en: string; text_es: string }, lang: string) => (lang === "es" ? r.text_es : r.text_en);
export const grp = (r: ScopeRow, lang: string) => (lang === "es" ? r.group_es : r.group_en);

/** Records acceptances (one call per submit). Returns the ref to send with reserve/pay. */
export async function recordScopeAcceptance(opts: {
  groups: ScopeGroup[];
  email?: string;
  language: "en" | "es";
  surface: "founding" | "quote" | "checkout" | "upgrade";
  checkboxText: Record<string, string>;
}): Promise<{ ok: true; ref: string } | { ok: false; error: string }> {
  const ref = `sa_${crypto.randomUUID()}`;
  const { data, error } = await supabase.functions.invoke("scope-accept", {
    body: {
      ref, email: opts.email || undefined, groups: opts.groups, language: opts.language, surface: opts.surface,
      water_consent: opts.groups.some(isCarGroup) ? true : undefined, checkbox_text: opts.checkboxText,
    },
  });
  if (error || !data?.ok) return { ok: false, error: data?.error ?? error?.message ?? "scope_accept_failed" };
  return { ok: true, ref };
}

/** Wakes the two functions the Reserve button calls, so the tap itself does not wait for them to start. Sends nothing and saves nothing. */
export function warmReserve() {
  const base = import.meta.env.VITE_SUPABASE_URL;
  if (!base || typeof fetch !== "function") return;
  for (const fn of ["scope-accept", "reservation-submit"]) void fetch(`${base}/functions/v1/${fn}`, { method: "GET", mode: "no-cors", cache: "no-store" }).catch(() => {});
}

export function checkboxText(group: ScopeGroup, lang: string) {
  const L = (language: string, en: string, es: string) => language === "es" ? es : en;
  const name = GROUP_NAME[group][lang === "es" ? 1 : 0];
  if (isCarGroup(group)) return UTILITY_USE[lang === 'es' ? 'es' : 'en'].carAcceptance;
  if (group === 'cleaning') return L(lang, `I've read what's included and not included in ${name}, and I understand my Pro will use my home's water and electricity during each visit.`, `Leí lo que incluye y no incluye ${name}, y entiendo que mi Pro usará el agua y la electricidad de mi casa durante cada visita.`);
  return L(lang, `I've read what's included and not included in ${name}.`, `Leí lo que incluye y no incluye ${name}.`);
}

/** Matches the server's service_scope-derived required work; safety/exit remain separate. */
export function scopeChecklistItems(rows: ScopeRow[], service: string, kind: string | null) {
  const services: ScopeService[] = service === 'cleaning'
    ? kind === 'quarterly_deep_clean' ? ['cleaning', 'cleaning_deep_clean'] : ['cleaning']
    : service === 'lawn' ? ['lawn'] : kind === 'full_detail' ? ['car_wash', 'car_detail'] : ['car_wash'];
  return rows.filter(row => row.active && row.section === 'included' && services.includes(row.service))
    .sort((a, b) => a.service.localeCompare(b.service) || a.sort_order - b.sort_order)
    .map(row => ({ key: `scope:${row.service}:${row.sort_order}`, en: row.text_en, es: row.text_es }));
}
