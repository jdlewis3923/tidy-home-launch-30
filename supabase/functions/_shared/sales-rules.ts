// Pure Sales desk rules (no Deno, no network) — tested in src/test/sales-rules.test.ts.
import { cleaningSizeFromRange, type CleaningSize } from './pricing-canon.ts';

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
export function followupDue(row: SalesRow, now: Date, ctx: { smsStopped: boolean; recentOtherText: boolean; escalated: boolean; holiday?: boolean }):
  { kind: "24h" | "72h" } | { skip: string } {
  if (row.is_test) return { skip: "test" };
  if (row.channel !== "sms" || !row.phone) return { skip: "not_sms" };
  if (row.booked) return { skip: "booked" };
  if (row.followup_stop_reason) return { skip: row.followup_stop_reason };
  if (ctx.smsStopped) return { skip: "stopped" };
  if (ctx.escalated || row.stage === "support") return { skip: "support_or_escalated" };
  if (row.explicit_decline) return { skip: "declined" };
  if (row.in_area === false || row.stage === "out_of_area") return { skip: "out_of_area" };
  if (!row.stage || !SALES_STAGES.has(row.stage)) return { skip: "not_a_sale" };
  if (!row.last_customer_at || !row.last_tidy_at) return { skip: "no_exchange" };
  // Tidy must have spoken last (the customer is the one who went quiet).
  if (Date.parse(row.last_tidy_at) < Date.parse(row.last_customer_at)) return { skip: "customer_waiting_on_tidy" };
  if (ctx.recentOtherText) return { skip: "other_text_24h" };
  if (ctx.holiday) return { skip: "holiday" };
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

/** Booking-recovery text. Only when the saved selections are verified (services + price); otherwise null (owner task only). */
export function recoveryText(r: { first_name: string | null; lang: string | null; selections: { services?: string[] | null; price_cents?: number | null } | null }): string | null {
  const ok = (r.selections?.services ?? []).length > 0 && (r.selections?.price_cents ?? 0) > 0;
  if (!ok) return null;
  const name = (r.first_name ?? "").trim().split(/\s+/)[0];
  if (r.lang === "es") {
    return `Hola${name ? ", " + name : ""}. Notamos que no se completó tu solicitud con Tidy. Guardamos el plan y el precio que seleccionaste, y no se realizó ningún cobro. Si deseas continuar, podemos ayudarte a contratar tu servicio directamente por aquí.`;
  }
  return `Hi${name ? " " + name : ""}, we noticed your Tidy booking wasn't completed. Your selected plan and price have been saved, and nothing was charged. If you'd like, we can help you complete your booking right here by text.`;
}

/** US holidays (ET date YYYY-MM-DD) when non-urgent automated follow-ups wait a day. */
export function isHoliday(etDate: string): boolean {
  const [y, m, d] = etDate.split("-").map(Number);
  const md = `${m}-${d}`;
  if (["1-1", "7-4", "12-24", "12-25", "12-31"].includes(md)) return true;
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (m === 5 && dow === 1 && d + 7 > 31) return true;             // Memorial Day (last Mon of May)
  if (m === 9 && dow === 1 && d <= 7) return true;                 // Labor Day
  if (m === 11 && dow === 4 && d >= 22 && d <= 28) return true;    // Thanksgiving
  if (m === 11 && dow === 5 && d >= 23 && d <= 29) return true;    // day after Thanksgiving
  return false;
}

const words = (t: string) => new Set(t.toLowerCase().replace(/[^a-záéíóúñü0-9$ ]/g, " ").split(/\s+/).filter((w) => w.length > 3));
/** True when a draft reuses most of a message Tidy already sent (no repeated pitches across channels). */
export function repeatsPrior(draft: string, priors: string[], threshold = 0.6): boolean {
  const a = words(draft);
  if (a.size < 5) return false;
  return priors.some((p) => { const b = words(p); let hit = 0; for (const w of a) if (b.has(w)) hit++; return hit / a.size >= threshold; });
}

export type Plan = { services?: string[]; cleaning_size?: number | null; bathrooms?: number | null; cleaning_cadence?: string | null; lawn_size?: number | null; lawn_cadence?: string | null; car_size?: number | null;
  /** Custom-quote sizes (over 7,000 sq ft home / over 12,000 sq ft of grass) and bundle gift add-on keys (owner rule Jan 1 2027). */
  cleaning_quote?: boolean; lawn_quote?: boolean; gifts?: string[] };
const CODE: Record<string, string> = { cleaning: "c", lawn: "l", car: "d" };
const CAD = ["monthly", "biweekly", "weekly"];
/** Bathroom counts /founding accepts (src/lib/foundingLink.ts); others round up to the next one. */
const BATHS = [1, 2, 2.5, 3, 3.5, 4, 5, 5.5, 6, 6.5, 7];
/** /founding reads cs as the square-footage band and applies the bathroom rule itself, so an already moved-up size goes back one. */
function linkSize(size: number, baths: number | null): number {
  if (!baths || size < 2 || size > 5) return size;
  return cleaningSizeFromRange(size as CleaningSize, baths) === size ? size : size - 1;
}
/** Prefilled /founding link (same format as src/lib/foundingLink.ts) so they can book without starting over. */
export function bookingLink(zip: string | null, plan: Plan | null, src = "sales-desk"): string | null {
  if (!zip || !["33156", "33183", "33186"].includes(zip) || !plan?.services?.length) return null;
  const p: string[] = [`zip=${zip}`, `svc=${plan.services.map((x) => CODE[x]).filter(Boolean).join(",")}`];
  const cad = [plan.services.includes("cleaning") && CAD.includes(plan.cleaning_cadence ?? "") ? `c:${plan.cleaning_cadence}` : "", plan.services.includes("lawn") && CAD.includes(plan.lawn_cadence ?? "") ? `l:${plan.lawn_cadence}` : ""].filter(Boolean);
  if (cad.length) p.push(`cad=${cad.join(",")}`);
  if (plan.services.includes("cleaning") && plan.cleaning_quote) p.push("cs=quote");
  else if (plan.services.includes("cleaning") && plan.cleaning_size && plan.cleaning_size >= 1 && plan.cleaning_size <= 5) {
    const baths = plan.bathrooms ? BATHS.find((b) => b >= plan.bathrooms!) ?? null : null;
    p.push(`cs=${linkSize(plan.cleaning_size, baths)}`);
    if (baths) p.push(`cb=${baths}`);
  }
  if (plan.services.includes("lawn") && plan.lawn_quote) p.push("ls=quote");
  else if (plan.services.includes("lawn") && plan.lawn_size && plan.lawn_size >= 1 && plan.lawn_size <= 3) p.push(`ls=${plan.lawn_size}`);
  if (plan.services.includes("car") && plan.car_size && plan.car_size >= 1 && plan.car_size <= 3) p.push(`ds=${plan.car_size}`);
  const gifts = (plan.gifts ?? []).filter((g) => /^[a-z0-9_]{2,40}$/.test(g)).slice(0, 2);
  if (gifts.length) p.push(`gifts=${gifts.join(",")}`);
  p.push(`src=${src}`);
  return `https://jointidy.co/founding?${p.join("&")}`;
}

export type Objection = { type: string; source: "stated" | "inferred"; resolved: boolean };
/** Objections still open (resolved ones never come back in a follow-up). */
export function openObjections(list: Objection[] | null | undefined): Objection[] {
  return (list ?? []).filter((o) => o && o.type && o.type !== "none" && !o.resolved);
}

/** Pipeline KPIs for the nightly report. Booked, activated (card confirmed) and paid (first charge) stay separate. */
export function salesKpis(input: {
  rows: { in_area: boolean | null; stage: string | null; quote_monthly_cents: number | null; booked: boolean; explicit_decline: boolean; objections: Objection[]; first_inquiry_at: string | null; booked_at: string | null; followups_sent: number }[];
  followupBookings: number;
  subs: { card_confirmed_at: string | null; first_charge_at: string | null; monthly_total_cents: number | null; status: string | null; src: string | null }[];
  bookingsBySource: Record<string, number>;
  spendCents: number;
}) {
  const sales = input.rows.filter((r) => r.stage !== "support");
  const qualified = sales.filter((r) => r.in_area === true);
  const quoted = qualified.filter((r) => (r.quote_monthly_cents ?? 0) > 0);
  const bookedQuoted = quoted.filter((r) => r.booked).length;
  const objs = sales.flatMap((r) => (r.objections ?? []).filter((o) => o.type !== "none"));
  const resolved = objs.filter((o) => o.resolved).length;
  const followed = sales.filter((r) => r.followups_sent > 0).length;
  const times = sales.filter((r) => r.booked && r.first_inquiry_at && r.booked_at).map((r) => (Date.parse(r.booked_at!) - Date.parse(r.first_inquiry_at!)) / 3600000).sort((a, b) => a - b);
  const median = times.length ? (times.length % 2 ? times[(times.length - 1) / 2] : (times[times.length / 2 - 1] + times[times.length / 2]) / 2) : null;
  const pipeline = qualified.filter((r) => !r.booked && !r.explicit_decline).reduce((s, r) => s + (r.quote_monthly_cents ?? 0), 0);
  const live = input.subs.filter((s) => s.status !== "canceled");
  const activated = live.filter((s) => s.card_confirmed_at);
  const paid = live.filter((s) => s.first_charge_at);
  const paidBySource: Record<string, number> = {};
  for (const s of paid) paidBySource[s.src ?? "unknown"] = (paidBySource[s.src ?? "unknown"] ?? 0) + 1;
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
  return {
    qualifiedLeads: qualified.length,
    quoteToBookingPct: pct(bookedQuoted, quoted.length), quoted: quoted.length, bookedQuoted,
    objectionResolutionPct: pct(resolved, objs.length), objections: objs.length,
    followupToBookingPct: pct(input.followupBookings, followed), followedUp: followed,
    medianHoursToBooking: median === null ? null : Math.round(median * 10) / 10,
    bookingsBySource: input.bookingsBySource,
    paidBySource,
    activatedMembers: activated.length, paidMembers: paid.length,
    costPerPayingMemberCents: paid.length ? Math.round(input.spendCents / paid.length) : null,
    pipelineMrrCents: pipeline,
    activatedMrrCents: activated.reduce((s, x) => s + (x.monthly_total_cents ?? 0), 0),
    paidMrrCents: paid.reduce((s, x) => s + (x.monthly_total_cents ?? 0), 0),
  };
}

/** STOP-style keywords (carrier + Twilio opt-out list, plus Spanish). */
export function isOptOutText(body: unknown): boolean {
  return /^\s*(stop|stopall|stop all|unsubscribe|cancel|end|quit|optout|opt out|revoke|baja|parar|alto)\s*[.!]*\s*$/i.test(String(body ?? ''));
}


/** Pro prospects (independent cleaning businesses Tidy texted) are never customers: match by last 10 digits. */
export function prospectPhoneSet(leads: { phone: string | null }[] | null | undefined): Set<string> {
  return new Set((leads ?? []).map((l) => (l.phone ?? "").replace(/\D/g, "").slice(-10)).filter((d) => d.length === 10));
}
export function isProspectPhone(phone: string | null | undefined, set: Set<string>): boolean {
  const d = (phone ?? "").replace(/\D/g, "").slice(-10);
  return d.length === 10 && set.has(d);
}
