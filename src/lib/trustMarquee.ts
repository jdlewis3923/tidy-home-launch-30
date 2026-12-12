/** Wording and rules for the /founding trust strip and the first-visit band. Display only: nothing priced here. */
type Copy = { en: string; es: string };
export type TrustItem = { id: string; label_en: string; label_es: string; sort_order: number; is_active: boolean };

/** Shown until the saved list loads, and if it cannot be read. Mirrors the rows the table starts with. */
export const DEFAULT_TRUST_ITEMS: TrustItem[] = [
  ["Background-checked Tidy Pros", "Pros de Tidy con verificación de antecedentes"],
  ["Tidy is licensed and insured", "Tidy tiene licencia y seguro"],
  ["48-hour service guarantee, in writing", "Garantía de servicio de 48 horas, por escrito"],
  ["Same Tidy Pro every visit", "El mismo Pro de Tidy en cada visita"],
  ["Reserve free, no card", "Reserva gratis, sin tarjeta"],
].map(([label_en, label_es], i) => ({ id: `default-${i}`, label_en, label_es, sort_order: (i + 1) * 10, is_active: true }));

/** The band on the Price step. Founding benefit: shown only while founding spots are open in the visitor's ZIP. */
export const FIRST_VISIT = {
  lines: { en: ["Try your first visit.", "Not perfect? It's free."], es: ["Prueba tu primera visita.", "¿No quedó perfecta? Es gratis."] } as Record<"en" | "es", [string, string]>,
  sub: { en: "Cancel anytime after.", es: "Cancela cuando quieras después." } as Copy,
};

const BANNED = /\b(new|nuev[oa]s?|launching|easy|fácil(es)?|best|mejor(es)?|cheaper|más barat[oa]s?)\b|#\s*1|[$#]|\d\s*%/i;
// Third-party names an owner might reach for; a trust item must stand on Tidy's own facts.
const BRANDS = /\b(google|yelp|bbb|angi|thumbtack|nextdoor|facebook|instagram|checkr|stripe|home depot|amazon)\b/i;

/** Why a label cannot go on the strip, or "" when it can. Verifiable facts only: no superlatives, prices or other companies' names. */
export function trustItemIssue(label: string): string {
  const text = label.trim();
  if (text.length < 2) return "Add a label.";
  if (text.length > 48) return "Keep it under 48 characters.";
  if (BRANDS.test(text)) return "No other company names or logos.";
  if (BANNED.test(text)) return "No prices, percentages, superlatives or comparisons.";
  return "";
}

/** Active items in order; an empty or unreadable list falls back to the defaults. */
export function trustItems(rows: TrustItem[] | null | undefined): TrustItem[] {
  const live = (rows ?? []).filter(r => r.is_active && !trustItemIssue(r.label_en)).sort((a, b) => a.sort_order - b.sort_order);
  return live.length ? live : DEFAULT_TRUST_ITEMS;
}
