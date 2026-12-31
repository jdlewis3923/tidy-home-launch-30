import { describe, it, expect } from "vitest";
import { followupDue, objectionTally, callbackPriority, recoveryText, isHoliday, repeatsPrior, bookingLink, openObjections, salesKpis, prospectPhoneSet, isProspectPhone, type SalesRow } from "../../supabase/functions/_shared/sales-rules";
import { lintReply } from "../../supabase/functions/_shared/reply-lint";

const now = new Date("2026-12-26T15:00:00Z");
const h = (n: number) => new Date(now.getTime() - n * 3600_000).toISOString();
const base: SalesRow = {
  channel: "sms", phone: "+13055550000", customer_name: "Ileana", lang: "es", services: ["cleaning"], home_size: "2,500 sq ft",
  quote_monthly_cents: 27900, membership_value_cents: 334800, zip: "33186", in_area: true, stage: "quoted", intent: "medium",
  intent_score: 60, buying_signals: [], objection_type: "none", objection_source: null, objection_resolved: null,
  explicit_decline: false, booked: false, last_customer_at: h(30), last_tidy_at: h(29.9), followups_sent: 0, followup_stop_reason: null, is_test: false,
};
const ctx = { smsStopped: false, recentOtherText: false, escalated: false };

describe("followupDue", () => {
  it("24h follow-up after Tidy's quote goes unanswered", () => expect(followupDue(base, now, ctx)).toEqual({ kind: "24h" }));
  it("not before 24h", () => expect(followupDue({ ...base, last_customer_at: h(10), last_tidy_at: h(9) }, now, ctx)).toEqual({ skip: "not_yet" }));
  it("72h second only for medium/high intent", () => {
    const r = { ...base, followups_sent: 1, last_customer_at: h(80), last_tidy_at: h(50) };
    expect(followupDue(r, now, ctx)).toEqual({ kind: "72h" });
    expect(followupDue({ ...r, intent: "low", intent_score: 20 }, now, ctx)).toEqual({ skip: "low_intent_no_second" });
  });
  it("never a third", () => expect(followupDue({ ...base, followups_sent: 2, last_customer_at: h(100) }, now, ctx)).toEqual({ skip: "max_followups" }));
  it("stops for booked, declined, STOP, out of area, support, waiting on Tidy", () => {
    expect(followupDue({ ...base, booked: true }, now, ctx)).toEqual({ skip: "booked" });
    expect(followupDue({ ...base, explicit_decline: true }, now, ctx)).toEqual({ skip: "declined" });
    expect(followupDue(base, now, { ...ctx, smsStopped: true })).toEqual({ skip: "stopped" });
    expect(followupDue({ ...base, in_area: false }, now, ctx)).toEqual({ skip: "out_of_area" });
    expect(followupDue({ ...base, stage: "support" }, now, ctx)).toEqual({ skip: "support_or_escalated" });
    expect(followupDue({ ...base, last_tidy_at: h(31) }, now, ctx)).toEqual({ skip: "customer_waiting_on_tidy" });
    expect(followupDue({ ...base, channel: "web" }, now, ctx)).toEqual({ skip: "not_sms" });
  });
});

describe("objectionTally", () => {
  it("separates stated vs inferred and ignores silence", () => {
    const t = objectionTally([
      { objection_type: "price", objection_source: "stated", objection_resolved: false },
      { objection_type: "billing_confusion", objection_source: "inferred", objection_resolved: true },
      { objection_type: "none", objection_source: null, objection_resolved: null },
      { objection_type: "price", objection_source: null, objection_resolved: null },
    ]);
    expect(t).toEqual({ stated: { price: 1 }, inferred: { billing_confusion: 1 }, resolved: 1, open: 1 });
  });
});

describe("callbackPriority", () => {
  it("weights intent by membership value", () => {
    expect(callbackPriority(80, 600_000)).toBe(80);
    expect(callbackPriority(80, 0)).toBe(40);
    expect(callbackPriority(80, 600_000)).toBeGreaterThan(callbackPriority(80, 160_000));
  });
});

describe("recoveryText", () => {
  it("uses the approved wording and passes the lint (EN + ES)", () => {
    const en = recoveryText({ first_name: "Ana Diaz", lang: "en", selections: { services: ["cleaning", "lawn"], price_cents: 18400 } })!;
    expect(en).toBe("Hi Ana, we noticed your Tidy booking wasn't completed. Your selected plan and price have been saved, and nothing was charged. If you'd like, we can help you complete your booking right here by text.");
    expect(lintReply(en, "sms")).toEqual([]);
    const es = recoveryText({ first_name: "Ana", lang: "es", selections: { services: ["cleaning"], price_cents: 18900 } })!;
    expect(es.startsWith("Hola, Ana. Notamos que no se completó tu solicitud con Tidy.")).toBe(true);
    expect(lintReply(es, "sms")).toEqual([]);
  });
  it("sends nothing unless the saved selections are verified", () => {
    expect(recoveryText({ first_name: "Ana", lang: "en", selections: { services: [], price_cents: 18900 } })).toBeNull();
    expect(recoveryText({ first_name: "Ana", lang: "en", selections: { services: ["cleaning"], price_cents: null } })).toBeNull();
  });
});

describe("holidays, repeats, links, objections", () => {
  it("defers on holidays", () => {
    expect(isHoliday("2026-12-24")).toBe(true);
    expect(isHoliday("2026-12-25")).toBe(true);
    expect(isHoliday("2026-11-26")).toBe(true);
    expect(isHoliday("2026-12-26")).toBe(false);
    expect(followupDue(base, now, { ...ctx, holiday: true })).toEqual({ skip: "holiday" });
  });
  it("catches a repeated pitch", () => {
    const prior = "Your cleaning plan for 2,500 sq ft covers all five bedrooms and four bathrooms for $425 al mes";
    expect(repeatsPrior("Your cleaning plan for 2,500 sq ft covers all five bedrooms and four bathrooms for $425/month!", [prior])).toBe(true);
    expect(repeatsPrior("Hi Ileana, any questions about how the first visit works or what is included each time?", [prior])).toBe(false);
  });
  it("builds a prefilled booking link only for in-area plans", () => {
    expect(bookingLink("33186", { services: ["cleaning"], cleaning_size: 4, bathrooms: 4, cleaning_cadence: "monthly" })).toBe("https://jointidy.co/founding?zip=33186&svc=c&cad=c:monthly&cs=4&cb=4&src=sales-desk");
    expect(bookingLink("33101", { services: ["cleaning"], cleaning_size: 2 })).toBeNull();
  });
  it("drops resolved objections", () => {
    expect(openObjections([{ type: "trust", source: "stated", resolved: true }, { type: "price", source: "stated", resolved: false }])).toEqual([{ type: "price", source: "stated", resolved: false }]);
  });
  it("keeps booked, activated and paid separate", () => {
    const k = salesKpis({
      rows: [
        { in_area: true, stage: "quoted", quote_monthly_cents: 27900, booked: false, explicit_decline: false, objections: [], first_inquiry_at: null, booked_at: null, followups_sent: 1 },
        { in_area: true, stage: "booked", quote_monthly_cents: 18900, booked: true, explicit_decline: false, objections: [{ type: "price", source: "stated", resolved: true }], first_inquiry_at: "2026-12-20T10:00:00Z", booked_at: "2026-12-21T10:00:00Z", followups_sent: 0 },
        { in_area: false, stage: "out_of_area", quote_monthly_cents: null, booked: false, explicit_decline: false, objections: [], first_inquiry_at: null, booked_at: null, followups_sent: 0 },
      ],
      followupBookings: 0, bookingsBySource: { meta_lead_form: 1 }, spendCents: 9087,
      subs: [{ card_confirmed_at: "x", first_charge_at: null, monthly_total_cents: 18900, status: "trialing", src: "meta_lead_form" }],
    });
    expect(k.qualifiedLeads).toBe(2);
    expect(k.quoteToBookingPct).toBe(50);
    expect(k.objectionResolutionPct).toBe(100);
    expect(k.medianHoursToBooking).toBe(24);
    expect(k.pipelineMrrCents).toBe(27900);
    expect(k.activatedMembers).toBe(1);
    expect(k.paidMembers).toBe(0);
    expect(k.costPerPayingMemberCents).toBeNull();
  });
});

describe("owner holds", () => {
  it("a conversation the owner is handling gets no automated follow-up", () => {
    expect(followupDue({ ...base, followup_stop_reason: "owner_handling" }, now, ctx)).toEqual({ skip: "owner_handling" });
  });
});

import { isOptOutText } from "../../supabase/functions/_shared/sales-rules";
describe("opt-out keywords never count as an unanswered customer", () => {
  it("recognizes STOP-style replies, not normal questions", () => {
    for (const t of ["Stop", "STOP", " stop. ", "Unsubscribe", "baja", "Parar", "cancel"]) expect(isOptOutText(t)).toBe(true);
    for (const t of ["Stop by tomorrow?", "how much to stop the weeds", "Too much", ""]) expect(isOptOutText(t)).toBe(false);
  });
});

describe("Pro prospects are not customers", () => {
  it("matches prospect phones by last 10 digits and ignores customers", () => {
    const set = prospectPhoneSet([{ phone: "+17865872425" }, { phone: null }, { phone: "123" }]);
    expect(isProspectPhone("7865872425", set)).toBe(true);
    expect(isProspectPhone("+1 (786) 587-2425", set)).toBe(true);
    expect(isProspectPhone("+13055550100", set)).toBe(false);
    expect(isProspectPhone(null, set)).toBe(false);
  });
});
