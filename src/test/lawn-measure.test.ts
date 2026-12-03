import { describe, it, expect } from "vitest";
import { estimateFromParcel, normalizeStreet, ZIP_MEDIAN_TURF } from "../../supabase/functions/_shared/lawn-measure";

describe("lawn auto-measure", () => {
  it("normalizes addresses to the Property Appraiser format", () => {
    expect(normalizeStreet("7700 S.W. 120th Street, Apt 2")).toBe("7700 SW 120 ST");
  });
  it("known 33156 home: turf = lot − footprint − hardscape, high confidence", () => {
    const e = estimateFromParcel({ LOT_SIZE: 20000, BUILDING_BASE_AREA: 3500, FOLIO: "x" }, "33156", true);
    expect(e.source).toBe("parcel");
    expect(e.sqft).toBe(20000 - 3500 - (450 + 2400));
    expect(e.confidence).toBeGreaterThanOrEqual(0.8);
  });
  it("missing parcel falls back to the ZIP median with low confidence", () => {
    const e = estimateFromParcel(null, "33156", false);
    expect(e).toMatchObject({ source: "zip_median", sqft: ZIP_MEDIAN_TURF["33156"] });
    expect(e.confidence).toBeLessThan(0.8);
  });
  it("condo is flagged for review, not trusted", () => {
    const e = estimateFromParcel({ LOT_SIZE: 90000, CONDO_FLAG: "Y" }, "33183", true);
    expect(e.confidence).toBeLessThan(0.8);
    expect(e.evidence.reason).toBe("condo");
  });
  it("is deterministic (same input, same estimate)", () => {
    const p = { LOT_SIZE: 9000, BUILDING_BASE_AREA: 2200 };
    expect(estimateFromParcel(p, "33186", true)).toEqual(estimateFromParcel(p, "33186", true));
  });
});
