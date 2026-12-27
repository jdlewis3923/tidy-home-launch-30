import { describe, it, expect } from "vitest";
import {
  memberMilestone, memberWeeklyMinutes, supplyMinutes, evaluateService, road80TargetOn, readinessGates, isReady, adBand, channelSignal, normCadence,
  DEFAULT_WF_CONFIG, type ProSupply, type ServiceInput,
} from "../../supabase/functions/_shared/workforce";

const WEEKS = [
  { end: "2027-01-03", cum: 5 }, { end: "2027-01-10", cum: 10 }, { end: "2027-01-17", cum: 18 }, { end: "2027-01-24", cum: 26 },
  { end: "2027-01-31", cum: 35 }, { end: "2027-02-07", cum: 45 }, { end: "2027-02-14", cum: 56 }, { end: "2027-02-21", cum: 68 }, { end: "2027-02-28", cum: 80 },
];
const pro = (o: Partial<ProSupply> = {}): ProSupply => ({ id: "p", name: "P", service: "cleaning", ready: true, minutes_week: 2160, minutes_assumed: false, start_date: null, blockers: [], ...o });
const base = (o: Partial<ServiceInput> = {}): ServiceInput => ({
  service: "cleaning", committed_minutes: 0, committed_members: 0, unscheduled_members: 0, estimated_lines: 0, pipeline_leads: 0,
  bookings_now: 1, pros: [pro()], today: "2026-12-24", road80_weeks: [], ...o,
});

describe("workforce capacity engine", () => {
  it("uses exact 12 / 26 / 52 visits a year and 24 for car", () => {
    expect(memberWeeklyMinutes({ service: "lawn", cadence: "monthly", minutes_per_visit: 52, estimated: false, key: "a" })).toBeCloseTo(12);
    expect(memberWeeklyMinutes({ service: "lawn", cadence: "biweekly", minutes_per_visit: 52, estimated: false, key: "a" })).toBeCloseTo(26);
    expect(memberWeeklyMinutes({ service: "lawn", cadence: "weekly", minutes_per_visit: 52, estimated: false, key: "a" })).toBeCloseTo(52);
    expect(memberWeeklyMinutes({ service: "car", cadence: "shine", minutes_per_visit: 52, estimated: false, key: "a" })).toBeCloseTo(24);
  });
  it("weekly cleaning adds the quarterly deep-clean increment, not an extra visit", () => {
    const plain = 52 * 180 / 52;
    expect(memberWeeklyMinutes({ service: "cleaning", cadence: "weekly", minutes_per_visit: 180, estimated: false, key: "a" })).toBeCloseTo(plain + (4 * 180 * 0.5) / 52);
  });
  it("normalizes cadence words", () => {
    expect(normCadence("every 2 weeks", "cleaning")).toBe("biweekly");
    expect(normCadence("weekly", "lawn")).toBe("weekly");
    expect(normCadence("monthly", "cleaning")).toBe("monthly");
    expect(normCadence("monthly", "car")).toBe("shine");
  });
  it("counts only READY Pros whose start date has arrived; applicants count zero", () => {
    const pros = [pro(), pro({ id: "q", ready: false }), pro({ id: "r", start_date: "2027-01-11" })];
    expect(supplyMinutes(pros, "cleaning", "2026-12-24")).toEqual({ minutes: 2160, unknown: false, ready: 1 });
    expect(supplyMinutes(pros, "cleaning", "2027-01-11").minutes).toBe(4320);
  });
  it("booked work with no READY Pro is CRITICAL; nothing booked is NO_READY_CAPACITY, never green", () => {
    expect(evaluateService(base({ pros: [pro({ ready: false })], committed_minutes: 83 })).status).toBe("CRITICAL");
    expect(evaluateService(base({ pros: [] })).status).toBe("NO_READY_CAPACITY");
  });
  it("a ready Pro with unknown availability is UNVERIFIED", () => {
    expect(evaluateService(base({ pros: [pro({ minutes_week: null })], committed_minutes: 10 })).status).toBe("UNVERIFIED");
  });
  it("applies 65 / 75 / 90 committed thresholds", () => {
    expect(evaluateService(base({ committed_minutes: 0.66 * 2160 })).status).toBe("WATCH");
    expect(evaluateService(base({ committed_minutes: 0.76 * 2160 })).status).toBe("RECRUIT");
    expect(evaluateService(base({ committed_minutes: 0.91 * 2160 })).status).toBe("CRITICAL");
    expect(evaluateService(base({ committed_minutes: 0.3 * 2160 })).status).toBe("GREEN");
  });
  it("computes need-by, recruit-by (−28 days) and orientation-by (−7) from the forecast", () => {
    const r = evaluateService(base({ committed_minutes: 0.81 * 2160 }));
    expect(r.need_by).toBe("2026-12-24");
    expect(r.recruit_by).toBe("2026-11-26");
    expect(r.orientation_by).toBe("2026-12-17");
  });
  it("Road-to-80 target alone is a planning review (WATCH), not a recruit order", () => {
    const r = evaluateService(base({ committed_minutes: 0, road80_weeks: WEEKS, bookings_now: 1 }));
    expect(r.need_by_lane === null || r.need_by_lane === "road80").toBe(true);
    if (r.need_by_lane === "road80") expect(r.status).toBe("WATCH");
  });
  it("spec example: 24 members at 2 visits/mo of 3 h need ~11.08 visits/wk → one more Pro", () => {
    const committed = 24 * 24 * 180 / 52; // minutes
    const r = evaluateService(base({ committed_minutes: committed }));
    expect(committed / 180).toBeCloseTo(11.08, 1);
    expect(r.status).toBe("CRITICAL");
    expect(r.pro_equivalents).toBe(1);
  });
  it("Road to 80 target interpolates between scoreboard weeks", () => {
    expect(road80TargetOn("2027-01-10", WEEKS)).toBe(10);
    expect(road80TargetOn("2027-01-06", WEEKS)).toBeCloseTo(5 + 5 * 3 / 7);
    expect(road80TargetOn("2027-03-10", WEEKS)).toBe(80);
  });
  it("readiness: submitted ≠ cleared; every gate plus owner sign-off required", () => {
    const g = readinessGates({ contracts_signed: true, w9_status: "complete", bg_check_status: "pending", coi_review_status: "approved", coi_expires_at: "2027-06-01", badge_status: "active", training_passed: true, available_minutes_week: 2400, start_date: "2027-01-11", owner_ready_at: "2026-12-24" }, "2026-12-24");
    expect(isReady(g)).toBe(false);
    expect(g.find((x) => x.key === "background")?.ok).toBe(false);
    const ok = readinessGates({ contracts_signed: true, w9_status: "complete", bg_check_status: "clear", coi_review_status: "approved", coi_expires_at: "2027-06-01", badge_status: "active", training_passed: true, available_minutes_week: 2400, start_date: "2027-01-11", owner_ready_at: "2026-12-24" }, "2026-12-24");
    expect(isReady(ok)).toBe(true);
    const expired = readinessGates({ coi_review_status: "approved", coi_expires_at: "2026-12-01" }, "2026-12-24");
    expect(expired.find((x) => x.key === "insurance")?.ok).toBe(false);
  });
  it("ad band follows capacity: <70 eligible, 70–80 hold, 80–90 prioritize, 90+ or no Pro pause", () => {
    expect(adBand(0.5, 1)).toBe("eligible");
    expect(adBand(0.75, 1)).toBe("hold");
    expect(adBand(0.85, 1)).toBe("prioritize_capacity");
    expect(adBand(0.95, 1)).toBe("pause");
    expect(adBand(0.1, 0)).toBe("pause");
    expect(adBand(0.3, 1, true)).toBe("pause");
  });
  it("finance signal: GO needs 3 bookings, CPB ≤ $150, quote rate ≥ 80% and capacity eligible", () => {
    const c = { channel: "lsa", spend_cents: 30000, bookings: 3, matured_leads: 5, quoted: 9, in_area: 10, paying_members: 2, capacity_band: "eligible" as const };
    expect(channelSignal(c, true).signal).toBe("GO");
    expect(channelSignal({ ...c, bookings: 2 }, true).signal).toBe("HOLD");
    expect(channelSignal({ ...c, quoted: 5 }, true).signal).toBe("HOLD");
    expect(channelSignal({ ...c, capacity_band: "pause" }, true).signal).toBe("CUT");
    expect(channelSignal({ ...c, spend_cents: 100000 }, true).signal).toBe("CUT");
    expect(channelSignal({ ...c, bookings: 0, spend_cents: 30000, matured_leads: 1 }, true).signal).toBe("CUT");
    expect(channelSignal({ ...c, bookings: 0, spend_cents: 29000, matured_leads: 4 }, true).signal).toBe("HOLD");
    expect(channelSignal({ ...c, bookings: 1, spend_cents: 13500 }, true).signal).toBe("HOLD");
    expect(channelSignal(c, false).signal).toBe("ACTIVE");
    expect(channelSignal(c, true).cppm).toBe(150);
  });
  it("member-count milestones are secondary markers", () => {
    expect(memberMilestone(11)).toBeNull();
    expect(memberMilestone(21)?.at).toBe(20);
  });
  it("default planning member ≈ 2 visits a month", () => {
    expect(DEFAULT_WF_CONFIG.default_member_minutes_week.cleaning).toBe(83);
  });
});

import { coverageReport } from "../../supabase/functions/_shared/workforce";
describe("Stage 2 coverage report", () => {
  const today = "2027-01-15";
  const base = {
    today, names: { p1: "Ana", p2: "Luis" },
    serviceDays: [{ service: "cleaning", zip: "33156", weekday: 2, active: true }, { service: "cleaning", zip: "33156", weekday: 4, active: true }],
    claims: [{ pro_user_id: "p1", service: "cleaning", zip: "33156", weekday: 4, status: "active" }],
    availability: [{ pro_user_id: "p2", service: "cleaning", kind: "flexible", weekday: 2, zips: ["33156"], confirmed: false }],
    bookings: [{ id: "b1", user_id: "u1", service: "cleaning", zip: "33156", weekday: 4, claim_id: "c1", regular_pro_user_id: "p1", backup_pro_user_id: null, absence_preference: "ask" }],
    openItemsByBooking: {},
  };
  it("marks a served day with no Pro as request-only and counts potential extra supply", () => {
    const r = coverageReport({ ...base, requests: [] });
    const tue = r.coverage.find((c) => c.weekday === 2)!;
    expect(tue.state).toBe("request_only");
    expect(tue.potential_extra).toBe(1);
    expect(r.coverage.find((c) => c.weekday === 4)!.regular_pros).toEqual(["Ana"]);
  });
  it("flags a recruitment review at 3 distinct prospects in 14 days, not on duplicates or old requests", () => {
    const req = (who: string, at: string) => ({ who, service: "cleaning", zip: "33156", weekday: 2, at, source: "day_request" as const });
    const two = coverageReport({ ...base, requests: [req("a", "2027-01-10"), req("a", "2027-01-11"), req("b", "2027-01-12"), req("c", "2026-12-01")] });
    expect(two.demand_gaps[0].prospects).toBe(2);
    expect(two.demand_gaps[0].review).toBe(false);
    const three = coverageReport({ ...base, requests: [req("a", "2027-01-10"), req("b", "2027-01-12"), req("d", "2027-01-14")] });
    expect(three.demand_gaps[0].review).toBe(true);
  });
  it("never counts demand on a covered day as a gap", () => {
    const r = coverageReport({ ...base, requests: ["a", "b", "c"].map((who) => ({ who, service: "cleaning", zip: "33156", weekday: 4, at: "2027-01-14", source: "booking_preference" as const })) });
    expect(r.demand_gaps).toHaveLength(0);
  });
  it("shows members without a backup Pro as a continuity risk", () => {
    const r = coverageReport({ ...base, requests: [] });
    expect(r.continuity[0]).toMatchObject({ regular: "Ana", backup: null, risk: true });
    expect(r.totals.without_backup).toBe(1);
  });
});
