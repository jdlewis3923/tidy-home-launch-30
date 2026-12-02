import { describe, it, expect } from "vitest";
import { PATH_TARGETS, scoreMonth } from "@/lib/pathToAugust";

describe("Path to August scorecard", () => {
  it("has the eight targets with May–Jul ≥ $10K quit rule flags", () => {
    expect(PATH_TARGETS.map((t) => [t.month, t.active, t.profit])).toEqual([
      ["2026-12", 6, -200], ["2027-01", 20, 1400], ["2027-02", 42, -2000], ["2027-03", 65, 1100],
      ["2027-04", 87, 5100], ["2027-05", 98, 9600], ["2027-06", 105, 10500], ["2027-07", 113, 11500],
    ]);
    expect(PATH_TARGETS.filter((t) => t.quitRule).map((t) => t.month)).toEqual(["2027-05", "2027-06", "2027-07"]);
  });
  it("profit = revenue − Pro pay − $1,100 fixed − ops/marketing; green when at/above plan", () => {
    const r = scoreMonth({ targetActive: 6, targetProfit: -200, actualActive: 6, revenue: 1500, proPay: 500, other: 0 });
    expect(r.profit).toBe(-100);
    expect(r.activeGreen && r.profitGreen).toBe(true);
    expect(scoreMonth({ targetActive: 20, targetProfit: 1400, actualActive: 19, revenue: 0, proPay: 0, other: 0 }).activeGreen).toBe(false);
  });
  it("quit rule needs ≥ $10K profit", () => {
    expect(scoreMonth({ targetActive: 98, targetProfit: 9600, actualActive: 98, revenue: 20000, proPay: 8000, other: 1000, quitRule: true }).quitRuleMet).toBe(false);
    expect(scoreMonth({ targetActive: 98, targetProfit: 9600, actualActive: 98, revenue: 22000, proPay: 8000, other: 1000, quitRule: true }).quitRuleMet).toBe(true);
  });
});
