// Pure Sales desk rules (no Deno, no network) — tested in src/test/sales-rules.test.ts.

export type SalesRow = {
  channel: string;
  phone: string | null;
  customer_name: string | null;
  lang: string | null;
  services: string[];
  home_size: string | null;
  quote_monthly_cents: number | null;
  membership_value_cents: number | null;
  zip: string | null;
  in_area: boolean | null;
  stage: string | null;
  intent: string | null;
  intent_score: number | null;
  buying_signals: string[];
  objection_type: string | null;
  objection_source: string | null;
  objection_resolved: boolean | null;
  explicit_decline: boolean;
  booked: boolean;
  last_customer_at: string | null;
  last_tidy_at: string | null;
  followups_sent: number;
  followup_stop_reason: string | null;
  is_test: boolean;
};

const H = 3600_000;

/** Estimated 12-month membership value. */
export function membershipValueCents(monthlyCents: number | null): number | null {
  return monthlyCents && monthlyCents > 0 ? monthlyCents * 12 : null;
}

/** Callback priority 0-100: buying intent weighted by membership value (capped at $6,000/yr). */
export function callbackPriority(intentScore: number, valueCents: number | null): number {
  const v = Math.min(1, (valueCents ?? 0) / 600_000);
  return Math.round(Math.max(0, Math.min(100, intentScore)) * (0.5 + 0.5 * v));
}

const SALES_STAGES = new Set(["question", "quoted", "objection", "ready"]);

/**
 * Which follow-up (if any) is due now. 24h: one personalized check-in after Tidy's last reply went unanswered.
 * 72h: a second, different one only for medium/high intent with no explicit decline. Never more than two.
 */
export function followupDue(row: SalesRow, now: Date, ctx: { smsStopped: boolean; recentOtherText: boolean; escalated: boolean }):
  { kind: "24h" | "72h" } | { skip: string } {
  if (row.is_test) return { skip: "test" };
  if (row.channel !== "sms" || !row.phone) return { skip: "not_sms" };
  if (row.booked) return { skip: "booked" };
  if (ctx.smsStopped) return { skip: "stopped" };
  if (ctx.escalated || row.stage === "support") return { skip: "support_or_escalated" };
  if (row.explicit_decline) return { skip: "declined" };
  if (row.in_area === false || row.stage === "out_of_area") return { skip: "out_of_area" };
  if (!row.stage || !SALES_STAGES.has(row.stage)) return { skip: "not_a_sale" };
  if (!row.last_customer_at || !row.last_tidy_at) return { skip: "no_exchange" };
  // Tidy must have spoken last (the customer is the one who went quiet).
  if (Date.parse(row.last_tidy_at) < Date.parse(row.last_customer_at)) return { skip: "customer_waiting_on_tidy" };
  if (ctx.recentOtherText) return { skip: "other_text_24h" };
  const quietH = (now.getTime() - Date.parse(row.last_customer_at)) / H;
  if (quietH > 10 * 24) return { skip: "too_old" };
  if (row.followups_sent === 0 && quietH >= 24) return { kind: "24h" };
  if (row.followups_sent === 1 && quietH >= 72) {
    if ((row.intent_score ?? 0) < 40 || row.intent === "low") return { skip: "low_intent_no_second" };
    return { kind: "72h" };
  }
  return { skip: row.followups_sent >= 2 ? "max_followups" : "not_yet" };
}

export type Tally = { stated: Record<string, number>; inferred: Record<string, number>; resolved: number; open: number };
export function objectionTally(rows: Pick<SalesRow, "objection_type" | "objection_source" | "objection_resolved">[]): Tally {
  const t: Tally = { stated: {}, inferred: {}, resolved: 0, open: 0 };
  for (const r of rows) {
    if (!r.objection_type || r.objection_type === "none" || !r.objection_source) continue;
    const bucket = r.objection_source === "stated" ? t.stated : t.inferred;
    bucket[r.objection_type] = (bucket[r.objection_type] ?? 0) + 1;
    if (r.objection_resolved === true) t.resolved++; else t.open++;
  }
  return t;
}

export const OBJECTION_LABEL: Record<string, string> = {
  price: "price", value: "value", billing_confusion: "billing confusion", service_mismatch: "wrong service",
  trust: "trust", timing: "timing", other: "other",
};

/** Booking-recovery text from saved selections (owner approves the wording before sends are switched on). */
export function recoveryText(r: { first_name: string | null; lang: string | null; zip: string | null; selections: { services?: string[] | null; price_cents?: number | null } | null }): string {
  const es = r.lang === "es";
  const name = (r.first_name ?? "").trim().split(/\s+/)[0];
  const svcEn: Record<string, string> = { cleaning: "house cleaning", lawn: "lawn care", car: "car care" };
  const svcEs: Record<string, string> = { cleaning: "limpieza", lawn: "grama", car: "lavado de auto" };
  const list = (r.selections?.services ?? []).map((s) => (es ? svcEs : svcEn)[s] ?? s);
  const joined = list.length > 1 ? `${list.slice(0, -1).join(", ")} ${es ? "y" : "and"} ${list[list.length - 1]}` : list[0] ?? "";
  const price = r.selections?.price_cents ? `$${Math.round(r.selections.price_cents / 100)}` : "";
  if (es) {
    return `¡Hola${name ? " " + name : ""}! Tu registro con Tidy no se completó, pero guardamos todo: ${joined || "tu plan"}${r.zip ? ` en el ${r.zip}` : ""}${price ? `, ${price} al mes` : ""}. No se cobró nada. Responde SÍ y lo terminamos por aquí mismo.`;
  }
  return `Hi${name ? " " + name : ""}! Your Tidy booking didn't finish, but we saved everything: ${joined || "your plan"}${r.zip ? ` in ${r.zip}` : ""}${price ? `, ${price}/month` : ""}. Nothing was charged. Reply YES and we'll finish it for you right here.`;
}
