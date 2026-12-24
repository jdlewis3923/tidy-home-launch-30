import { describe, it, expect } from "vitest";
import { followupDue, objectionTally, callbackPriority, recoveryText, type SalesRow } from "../../supabase/functions/_shared/sales-rules";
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
  it("restates saved selections and passes the reply lint (EN + ES)", () => {
    const en = recoveryText({ first_name: "Ana Diaz", lang: "en", zip: "33183", selections: { services: ["cleaning", "lawn"], price_cents: 18400 } });
    expect(en).toContain("house cleaning and lawn care in 33183, $184/month");
    expect(lintReply(en, "sms")).toEqual([]);
    const es = recoveryText({ first_name: "Ana", lang: "es", zip: "33183", selections: { services: ["cleaning"], price_cents: 18900 } });
    expect(es).toContain("$189 al mes");
    expect(lintReply(es, "sms")).toEqual([]);
  });
});
