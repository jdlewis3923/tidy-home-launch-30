import { describe, it, expect } from "vitest";
import { applyTurfCheck, classifyAerial, combineTurf, estimateFromParcel, normalizeStreet, ZIP_MEDIAN_TURF } from "../../supabase/functions/_shared/lawn-measure";

describe("lawn auto-measure", () => {
  it("normalizes addresses to the Property Appraiser format", () => {
    expect(normalizeStreet("7700 S.W. 120th Street, Apt 2")).toBe("7700 SW 120 ST");
  });
  it("formula fallback subtracts footprint, hardscape and beds, and is never trusted alone", () => {
    const e = estimateFromParcel({ LOT_SIZE: 20000, BUILDING_BASE_AREA: 3500, FOLIO: "x" }, "33156", true);
    expect(e.source).toBe("parcel");
    expect(e.sqft).toBe(13650 - 2048); // open ground minus 15% beds
    expect(e.evidence.method).toBe("formula");
    expect(e.confidence).toBeLessThan(0.8);
  });
  it("aerial counts only green pixels inside the parcel: roof, pavers, pool and shadow are not grass", () => {
    // 10×10 px photo, 1 px = 10 sq ft. Parcel = whole image. Rows: 3 grass, 2 roof, 2 pavers, 1 pool, 2 shadow.
    const px = { grass: [70, 130, 60], roof: [120, 100, 90], pavers: [190, 185, 180], pool: [60, 150, 200], shadow: [20, 25, 20] };
    const rows = ["grass", "grass", "grass", "roof", "roof", "pavers", "pavers", "pool", "shadow", "shadow"] as const;
    const rgba = new Uint8Array(400);
    rows.forEach((kind, y) => { for (let x = 0; x < 10; x++) rgba.set([...px[kind], 255], (y * 10 + x) * 4); });
    const cover = classifyAerial(rgba, 10, 10, [[0, 0], [10, 0], [10, 10], [0, 10]], 10);
    expect(cover).toEqual({ veg_sqft: 300, shadow_sqft: 200, parcel_sqft: 1000 });
  });
  it("leans low: visible grass is the estimate, shade only widens the range, and neither exceeds the formula", () => {
    const t = combineTurf(1470, 4830, 2070, true, { veg_sqft: 717, shadow_sqft: 762, parcel_sqft: 5353 });
    expect(t.method).toBe("aerial");
    expect(t.turf_sqft).toBe(647);
    expect(t.high).toBe(1335);
    expect(t.high).toBeLessThanOrEqual(1470);
    expect(t.ask).toBe(false);          // both ends are Small
    const capped = combineTurf(1000, 10000, 2000, true, { veg_sqft: 6000, shadow_sqft: 0, parcel_sqft: 10000 });
    expect(capped.turf_sqft).toBe(1000);
  });
  it("no usable photo: formula at low confidence, customer is asked, answers never raise the estimate", () => {
    const t = combineTurf(4000, 9000, 2200, true, null);
    expect(t).toMatchObject({ method: "formula", turf_sqft: 4000, ask: true });
    expect(applyTurfCheck(t, "mostly_grass").turf_sqft).toBe(4000);
    expect(applyTurfCheck(t, "some_patio").turf_sqft).toBe(2800);
    expect(applyTurfCheck(t, "mostly_patio").turf_sqft).toBe(1400);
    expect(applyTurfCheck(t, "mostly_patio").ask).toBe(false);
  });
  it("range crossing a size band lowers confidence so the customer is asked", () => {
    const t = combineTurf(6000, 9000, 2000, true, { veg_sqft: 2500, shadow_sqft: 2500, parcel_sqft: 9000 });
    expect(t.turf_sqft).toBe(2500);
    expect(t.ask).toBe(true);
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
