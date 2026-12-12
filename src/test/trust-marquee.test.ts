import { describe, it, expect } from "vitest";
import { DEFAULT_TRUST_ITEMS, FIRST_VISIT, trustItemIssue, trustItems } from "@/lib/trustMarquee";

describe("founding trust strip", () => {
  it("starts with the five owner-approved items, each allowed in both languages", () => {
    expect(DEFAULT_TRUST_ITEMS.map(i => i.label_en)).toEqual(["Background-checked Tidy Pros", "Tidy is licensed and insured", "48-hour service guarantee, in writing", "Same Tidy Pro every visit", "Reserve free, no card"]);
    for (const i of DEFAULT_TRUST_ITEMS) { expect(trustItemIssue(i.label_en)).toBe(""); expect(trustItemIssue(i.label_es)).toBe(""); }
  });
  it("refuses superlatives, prices and other company names", () => {
    for (const bad of ["The best Pros", "New in Kendall", "Easy booking", "#1 in Miami", "Cheaper than most", "Launching soon", "From $45", "Save 10%", "Google Guaranteed", "As seen on Nextdoor"]) expect(trustItemIssue(bad)).not.toBe("");
  });
  it("shows active items in order and falls back to the defaults when the list is empty", () => {
    const row = (label_en: string, sort_order: number, is_active = true) => ({ id: label_en, label_en, label_es: label_en, sort_order, is_active });
    expect(trustItems([row("Insured", 20), row("Hidden", 5, false), row("48-hour guarantee", 10)]).map(i => i.label_en)).toEqual(["48-hour guarantee", "Insured"]);
    expect(trustItems([])).toBe(DEFAULT_TRUST_ITEMS);
    expect(trustItems([row("The best Pros", 1)])).toBe(DEFAULT_TRUST_ITEMS);
  });
  it("keeps the first-visit band to the owner's wording, with no dollar amount", () => {
    expect(FIRST_VISIT.lines.en.join(" ")).toBe("Try your first visit. Not perfect? It's free.");
    expect(FIRST_VISIT.sub.en).toBe("Cancel anytime after.");
    expect(JSON.stringify(FIRST_VISIT)).not.toMatch(/\$|usted/i);
  });
});
