import { describe, it, expect } from "vitest";
import { quote, unverifiedAmounts, quoteBrief } from "../../supabase/functions/_shared/quote-engine";
import { sizeFromHomeSqFt, CLEANING_MONTHLY } from "../../supabase/functions/_shared/pricing-canon";

describe("quote engine (checkout canon is the only source)", () => {
  it("Ileana: 2,500 sq ft with 4 bathrooms is Estate, $425/month once a month, $375 first month", () => {
    expect(quote({ zip: "33186", services: ["cleaning"], home_sqft: 2500, bathrooms: 4, cleaning_cadence: "monthly" }).status).toBe("verified");
    expect(sizeFromHomeSqFt(2500, 4)).toBe(4);
    const q = quote({ zip: "33186", services: ["cleaning"], home_sqft: 2500, bathrooms: 4, cleaning_cadence: "monthly" });
    expect(q.lines[0].size_name).toBe("Estate");
    expect(q.monthly_total).toBe(425);
    expect(q.first_month).toBe(375);
    expect(unverifiedAmounts("Your plan is $279/month", q)).toEqual([279]);
    expect(unverifiedAmounts("Your plan is $425/month, $375 your first month", q)).toEqual([]);
  });
  it("matches the checkout table for every size and cadence", () => {
    for (const s of [1, 2, 3, 4, 5] as const) for (const c of ["monthly", "biweekly", "weekly"] as const) {
      const sqft = [1000, 1800, 2800, 4000, 6000][s - 1];
      const q = quote({ zip: "33156", services: ["cleaning"], home_sqft: sqft, bathrooms: 1, cleaning_cadence: c });
      expect(q.monthly_total).toBe(CLEANING_MONTHLY[s][c]);
    }
  });
  it("per visit follows policy: 26 / 52 visits a year at the flat monthly price", () => {
    const q = quote({ zip: "33156", services: ["cleaning"], home_sqft: 1200, bathrooms: 1 });
    expect(q.lines[0].options.map((o) => o.per_visit_approx)).toEqual([139, 118, 105]);
  });
  it("three pricing levels: starting, estimated (range), verified", () => {
    expect(quote({ zip: "33183", services: ["cleaning"] }).status).toBe("starting");
    const est = quote({ zip: "33183", services: ["cleaning"], home_sqft: 1800 });
    expect(est.status).toBe("estimated");
    expect(est.monthly_total).toBeNull();
    expect(quoteBrief(est)).toContain("once a month $189–$279/month");
    expect(unverifiedAmounts("$189 to $279 a month depending on bathrooms", est)).toEqual([]);
    expect(unverifiedAmounts("$425/month", est)).toEqual([425]);
    const beds = quote({ zip: "33183", services: ["cleaning"], bedrooms: 3, bathrooms: 2, cleaning_cadence: "monthly" });
    expect(beds.status).toBe("starting"); // bedrooms are only a hint (owner, Dec 30 2026)
    expect(beds.lines).toEqual([]);
    const ver = quote({ zip: "33183", services: ["cleaning"], home_sqft: 1800, bathrooms: 2, cleaning_cadence: "monthly" });
    expect(ver.status).toBe("verified");
    expect(ver.monthly_total).toBe(189);
  });
  it("asks instead of estimating when facts are missing", () => {
    expect(quote({ zip: "33186", services: ["cleaning"], home_sqft: 2500 }).needs.join(" ")).toMatch(/bathrooms/);
    expect(quote({ services: ["cleaning"], home_sqft: 2500, bathrooms: 2 }).needs).toContain("service ZIP");
    expect(quote({ zip: "33186", services: ["lawn"] }).needs.join(" ")).toMatch(/lawn size/);
    expect(quote({ zip: "33186", services: ["car"] }).needs.join(" ")).toMatch(/vehicle/);
  });
  it("escalates what checkout would not auto-price", () => {
    expect(quote({ zip: "33186", services: ["lawn"], lawn_sqft: 15000 }).escalate.join(" ")).toMatch(/custom quote/);
    expect(quote({ zip: "33186", services: ["cleaning"], home_sqft: 8000, bathrooms: 4 }).escalate.length).toBe(1);
  });
  it("flags out of area and bundles totals", () => {
    expect(quote({ zip: "33101", services: ["cleaning"] }).in_area).toBe(false);
    const q = quote({ zip: "33183", services: ["cleaning", "lawn"], home_sqft: 1800, bathrooms: 2, cleaning_cadence: "monthly", lawn_size: 2, lawn_cadence: "biweekly" });
    expect(q.monthly_total).toBe(189 + 120);
    expect(q.first_month).toBe(189 + 120 - 50);
    expect(quoteBrief(q)).toContain("Plan total: $309/month; first month $259.");
  });
  it("lets an unsized service show its menu, but not other sizes once sized", () => {
    const lawnMenu = quote({ zip: "33183", services: ["lawn"] });
    expect(unverifiedAmounts("$45, $65 or $99 a month", lawnMenu)).toEqual([]);
    const sized = quote({ zip: "33183", services: ["cleaning"], home_sqft: 1200, bathrooms: 1 });
    expect(unverifiedAmounts("$189/month", sized)).toEqual([189]);
  });
});

import { askForNeeds } from "../../supabase/functions/_shared/quote-engine";
import { lintReply } from "../../supabase/functions/_shared/reply-lint";
describe("asks instead of estimating", () => {
  it("asks for bathrooms in EN/ES with no price", () => {
    const q = quote({ zip: "33183", services: ["cleaning"], home_sqft: 1800 });
    const en = askForNeeds(q.needs, "en")!;
    expect(en).toBe("Happy to get you your exact price! We just need how many bathrooms your home has. An estimate is perfectly fine; we confirm everything with you before anything is charged.");
    expect(en).not.toMatch(/\$/);
    expect(lintReply(en, "sms")).toEqual([]);
    expect(askForNeeds(q.needs, "es")).toContain("cuántos baños tiene");
  });
});

describe("live offers and lawn lot size (owner rule Jan 1 2027)", () => {
  it("never mentions the founding credit when the offer is closed", () => {
    const q = quote({ zip: "33156", services: ["lawn"], lawn_size: 2, lawn_cadence: "biweekly", founding_eligible: false });
    expect(q.founding_credit).toBe(0);
    expect(q.first_month).toBe(120);
    expect(quoteBrief(q)).not.toContain("with the $50 founding credit");
    expect(unverifiedAmounts("$120/month, first month $70", q)).toEqual([70]);
  });
  it("a lot size never prices a lawn", () => {
    const q = quote({ zip: "33156", services: ["lawn"], lawn_lot_sqft: 21780, lawn_cadence: "biweekly", founding_eligible: true });
    expect(q.lines).toHaveLength(0);
    expect(q.needs.join(" ")).toMatch(/grass area only, not the lot/);
  });
  it("appreciation only when live and asked: 10% from month two with the founding credit", () => {
    const base = { zip: "33156", services: ["lawn"], lawn_size: 3 as const, lawn_cadence: "biweekly" as const, founding_eligible: true, appreciation_requested: true };
    expect(quote({ ...base, appreciation_live: false }).appreciation).toBeNull();
    expect(quote({ ...base, appreciation_live: true }).appreciation).toEqual({ starts: "month_2", monthly_after: 163.8 });
  });
});

describe("custom quote and lot wording", () => {
  it("a custom-quote property carries no price menu", () => {
    const q = quote({ zip: "33156", services: ["cleaning"], home_sqft: 8500, bathrooms: 7, founding_eligible: true });
    expect(q.escalate.length).toBe(1);
    expect(q.allowed_amounts).not.toContain(595);
  });
  it("lot-only lawn asks for grass area, not the lot", () => {
    const q = quote({ zip: "33156", services: ["lawn"], lawn_lot_sqft: 21780 });
    expect(askForNeeds(q.needs, "en")).toMatch(/grass area only, not the lot/);
    expect(askForNeeds(q.needs, "es")).toMatch(/no el tamaño del terreno/);
  });
});

describe("service availability in quotes (owner rule Jan 1 2027)", () => {
  const pre = { status: "pre_opening", booking: "open", quotes: true, message_en: "Enrollment is open. Tidy Customer Care confirms your first visit date.", message_es: "La inscripción está abierta." };
  it("prices a pre-opening service and tells the assistant the availability wording", () => {
    const q = quote({ zip: "33156", services: ["lawn"], lawn_size: 2, lawn_cadence: "monthly", availability: { lawn: pre } });
    expect(q.lines).toHaveLength(1);
    expect(q.bookable).toBe(true);
    expect(quoteBrief(q)).toContain("Enrollment is open");
  });
  it("never prices a service with quotes off and never offers a link when booking is not open", () => {
    const q = quote({ zip: "33156", services: ["car"], vehicle: "suv", availability: { car: { ...pre, booking: "waitlist", quotes: false } } });
    expect(q.lines).toHaveLength(0);
    expect(q.bookable).toBe(false);
    expect(q.needs).toEqual([]);
    expect(quoteBrief(q)).toMatch(/NO booking link/);
  });
});
