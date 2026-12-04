import { describe, it, expect } from "vitest";
import { rangeStart, stepRates } from "@/lib/foundingFunnel";
import { foundingDropoffLines } from "../../supabase/functions/_shared/founding-dropoff";

describe("founding funnel", () => {
  it("today starts at midnight Miami time", () => {
    expect(rangeStart("today", new Date("2026-12-04T16:50:00Z"))).toBe("2026-12-04T05:00:00.000Z");
    expect(rangeStart("today", new Date("2026-12-05T03:00:00Z"))).toBe("2026-12-04T05:00:00.000Z");
  });
  it("step rate is share of previous step", () => {
    const r = stepRates([{ key: "a", label: "A", sessions: 4 }, { key: "b", label: "B", sessions: 1 }, { key: "c", label: "C", sessions: 0 }]);
    expect(r.map((s) => s.pctOfPrev)).toEqual([100, 25, 0]);
  });
  it("digest leads with an emergency line when a real visitor hit a technical failure", () => {
    const base = { steps: [{ key: "landed", label: "Landed", sessions: 2 }], causes: [], prices: null, partial_leads: 1 };
    expect(foundingDropoffLines({ ...base, tech_failures: 0 })[0]).toBe("Visits: Landed 2");
    expect(foundingDropoffLines({ ...base, tech_failures: 2 })[0]).toMatch(/^EMERGENCY · 2 technical failures/);
  });
});
