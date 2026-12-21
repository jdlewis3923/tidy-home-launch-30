import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { carRrule, carStartDate } from "../../supabase/functions/_shared/jobber-rules";

const read = (p: string) => readFileSync(p, "utf8");
const sql = read("drizzle/migrations/0411_car_care_open_capacity.sql");

describe("car care is open with one Saturday-only Pro (owner, Dec 21 2026)", () => {
  it("first car visits are Saturdays, never before Saturday, January 16, 2027", () => {
    expect(carStartDate("2026-12-28", "2027-01-16")).toBe("2027-01-16");
    expect(new Date("2027-01-16T12:00:00Z").getUTCDay()).toBe(6);
    expect(carStartDate("2027-01-18", "2027-01-16")).toBe("2027-01-23");
    expect(carStartDate("2027-01-23", "2027-01-16")).toBe("2027-01-23");
  });
  it("car jobs repeat on Saturdays only, split across alternating Saturdays", () => {
    expect(carRrule(2, 0)).toBe("FREQ=MONTHLY;BYDAY=1SA,3SA");
    expect(carRrule(2, 1)).toBe("FREQ=MONTHLY;BYDAY=2SA,4SA");
    for (const w of [1, 2] as const) for (const g of [0, 1] as const) expect(carRrule(w, g).split("BYDAY=")[1]).toMatch(/^\dSA(,\dSA)?$/);
    const sync = read("supabase/functions/jobber-sync/index.ts");
    expect(sync).toContain("rrule: carRrule(2, carGroup)");
    expect(sync).toContain("spec.service === 'detailing' ? carStart : startDate");
  });
  it("capacity is 8 washes per Saturday and Shine Wash counts as 2 washes a month", () => {
    expect(sql).toContain('{"washes_per_saturday": 8, "saturdays_per_month": 4}');
    expect(sql).toMatch(/'detailing' = ANY\(coalesce\(_services, '\{\}'\)\) THEN 2/);
    expect(sql).toMatch(/NOT r\.is_test_row/);
  });
  it("a car reservation over capacity goes to the priority list, and the server reports it", () => {
    expect(sql).toMatch(/car_capacity_used\(NEW\.id\) \+ need > public\.car_capacity_cap\(\)/);
    expect(sql).toContain("NEW.waitlist_services := NEW.waitlist_services || 'detailing'::text");
    expect(sql).toContain("RAISE EXCEPTION 'car_care_full'");
    expect(read("supabase/functions/reservation-submit/index.ts")).toContain("waitlist: row.waitlist_services ?? []");
  });
});
