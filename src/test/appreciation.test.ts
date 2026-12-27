import { describe, expect, it } from "vitest";
import { APPR, APPRECIATION_PERCENT, appreciationOff, appreciationStartsMonthTwo } from "@/lib/appreciation";
import * as server from "../../supabase/functions/_shared/appreciation.ts";

const BANNED = /\b(new|launching|best|easy|#1|cheaper|vetted|employee|staff|laundry|maid|reserve|reservation)\b/i;
const all = (o: unknown): string[] => typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(all) : [];

describe("Tidy Appreciation", () => {
  it("client and server agree on the percent and the start rule", () => {
    expect(APPRECIATION_PERCENT).toBe(server.APPRECIATION_PERCENT);
    expect(server.appreciationStart({ live: true, eligible: true, introCredit: false })).toBe("month_1");
    expect(server.appreciationStart({ live: true, eligible: true, introCredit: true })).toBe("month_2");
    expect(server.appreciationStart({ live: false, eligible: true, introCredit: false })).toBeNull();
    expect(server.appreciationStart({ live: true, eligible: false, introCredit: false })).toBeNull();
    expect(appreciationStartsMonthTwo(true)).toBe(true);
  });
  it("discount math matches Stripe's percent rounding", () => {
    expect(appreciationOff(139)).toBe(13.9);
    expect(appreciationOff(45)).toBe(4.5);
    expect(server.appreciationCents(25600)).toBe(2560);
    expect(server.appreciationCents(8900)).toBe(890);
  });
  it("copy is brand-safe in both languages", () => {
    for (const s of all(APPR)) expect(s).not.toMatch(BANNED);
    expect(APPR.line.es).toContain("grama");
    expect(all(APPR).join(" ")).not.toMatch(/césped/);
  });
});
