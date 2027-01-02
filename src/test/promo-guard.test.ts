import { describe, it, expect } from "vitest";
import { promoHoldReason, isSalesOriented, servicesMentioned } from "../../supabase/functions/_shared/promo-guard";
import { FALLBACK, toMap, availabilityLines } from "../../supabase/functions/_shared/service-availability";

const allOff = { ...FALLBACK };
const lawnOn = toMap([{ ...FALLBACK.lawn, promotions: true, status: "operational" }]);

describe("promotion guard (owner rule Jan 1 2027)", () => {
  it("holds a priced post while the service's promotions are paused", () => {
    expect(promoHoldReason("House cleaning from $139/mo. Book today.", allOff)).toMatch(/cleaning/);
  });
  it("holds 'Do you have Tidy?' brand-sell posts when nothing may be promoted", () => {
    expect(promoHoldReason("Do you have Tidy? Tidy is your home's own team.", allOff)).toMatch(/every service/);
  });
  it("lets educational content through", () => {
    expect(isSalesOriented("Three signs your grass needs a higher mowing height this winter.")).toBe(false);
    expect(promoHoldReason("Three signs your grass needs a higher mowing height this winter.", allOff)).toBeNull();
  });
  it("releases a lawn sales post once lawn promotions are on, but not a cleaning one", () => {
    expect(promoHoldReason("Lawn care from $45 a month.", lawnOn)).toBeNull();
    expect(promoHoldReason("Limpieza desde $139/mes.", lawnOn)).toMatch(/cleaning/);
  });
  it("reads services in Spanish", () => {
    expect(servicesMentioned("tu casa, tu grama y tu carro")).toEqual(["lawn", "car"]);
  });
  it("availability lines only for services not fully operational", () => {
    expect(availabilityLines(lawnOn, ["lawn", "cleaning"], "en")).toEqual([FALLBACK.cleaning.message_en]);
  });
});
