import { describe, it, expect } from "vitest";
import { findCorrection, correctionDecision, type PriceCorrection } from "../../supabase/functions/_shared/price-correction";

const ileana: PriceCorrection = { id: "pc-ileana-2026-12-24", phone: "(305) 555-8529", monthly_cents: 42500, first_month_cents: 22900, reason: "quote error", approved_by: "owner", approved_at: "2026-12-24", status: "active" };

describe("approved pricing corrections", () => {
  it("matches by phone (any format) or email, only while active", () => {
    expect(findCorrection([ileana], { phones: ["+13055558529"], emails: [] })?.id).toBe("pc-ileana-2026-12-24");
    expect(findCorrection([{ ...ileana, status: "used" }], { phones: ["+13055558529"], emails: [] })).toBeNull();
    expect(findCorrection([ileana], { phones: ["+13055550000"], emails: [] })).toBeNull();
  });
  it("first month is exactly $229 on the approved $425 plan (replaces the $50 coupon)", () => {
    expect(correctionDecision(ileana, 42500)).toEqual({ action: "apply", amount_off_cents: 19600 });
  });
  it("holds for the owner if she booked a different plan", () => {
    expect(correctionDecision(ileana, 78200).action).toBe("hold");
  });
});
