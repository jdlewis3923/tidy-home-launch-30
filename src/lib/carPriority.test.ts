import { describe, it, expect } from "vitest";
import { carPriorityConfig, CAR_PRICING_LATER } from "@/lib/carPriority";
import { carDetailingConfig } from "@/pages/CarDetailing";

describe("Car Care while priority-list only", () => {
  it("shows no price anywhere in the page content", () => {
    const shown = carPriorityConfig(carDetailingConfig);
    expect(JSON.stringify(shown)).not.toMatch(/\$\s?\d/);
    expect(shown.plans).toHaveLength(0);
    expect(shown.seo.service).toBeUndefined();
    expect(shown.faqs).toHaveLength(carDetailingConfig.faqs.length);
  });
  it("uses the owner's wording", () => {
    expect(CAR_PRICING_LATER.en).toBe("Pricing announced at opening");
  });
});
