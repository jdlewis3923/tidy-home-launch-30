import { describe, expect, it } from "vitest";
import { ORIENTATION_COPY, ORIENTATION_SECTIONS, stageNumber } from "@/lib/orientation";
import { orientationSlides } from "@/components/pro/orientation/OrientationSlide";
import { orientationVisual, orientationImage } from "@/lib/orientation-design";
import { ORIENTATION_STANDARDS } from "@/lib/orientation-standards";

describe("orientation preview preserves content and stage gates", () => {
  it("keeps exactly four sections and the specified gates", () => {
    expect(ORIENTATION_SECTIONS).toHaveLength(4);
    expect(ORIENTATION_SECTIONS.map(s => s.min)).toEqual([4, 6, 6, 7]);
    expect(stageNumber("unknown")).toBe(0);
  });
  it("only includes slides belonging to unlocked sections", () => {
    for (const [stage, count] of [["applied", 0], ["proof", 0], ["agreement", 1], ["background", 3], ["insured", 4]] as const) {
      const sections = ORIENTATION_SECTIONS.filter(s => stageNumber(stage) >= s.min);
      expect(sections).toHaveLength(count);
      expect(orientationSlides(sections).every(s => s.section.min <= stageNumber(stage))).toBe(true);
    }
  });
  it("uses the exact bilingual source blocks without changing content", () => {
    const slides = orientationSlides(ORIENTATION_SECTIONS);
    expect(slides.length).toBeGreaterThanOrEqual(56);
    for (const slide of slides) {
      expect(slide.block).toBe(ORIENTATION_COPY[slide.section.id][slide.index]);
      expect(slide.block.title && slide.block.esTitle).toBeTruthy();
      if (!["Cleaning scope", "Lawn scope", "Car care scope"].includes(slide.block.title)) expect(slide.block.body && slide.block.es).toBeTruthy();
    }
    expect(slides.filter(s => s.block.pair)).toHaveLength(14);
  });
  it("uses graphic layouts where pictures showed shirts: no cover, kit, badge or Pro photos", () => {
    const slides = orientationSlides(ORIENTATION_SECTIONS);
    const visuals = slides.map(s => orientationVisual(s.block, s.section.id, s.index));
    expect(new Set(visuals.map(v => v.tone)).size).toBe(4);
    expect(visuals[0].layout).toBe("opener");
    for (const layout of ["opener", "pillars", "relationship", "gates", "coverage", "kit", "badge", "comparison", "timeline", "philosophy"]) {
      expect(visuals.some(v => v.layout === layout)).toBe(true);
    }
    expect(visuals.every(v => v.image === undefined)).toBe(true);
    for (const title of ["Welcome to TIDY", "Your kit", "Your badge", "Communication", "Cleaning scope", "Lawn scope", "Car care scope", "Your photo record", "Scenario: no access", "At the door", "Independent contractor relationship"]) {
      const i = slides.findIndex(s => s.block.title === title);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(visuals[i].references).toHaveLength(0);
      expect(slides[i].block.image).toBeUndefined();
      expect(slides[i].block.pair).toBeUndefined();
    }
    // Real photos only (Dec 7 2026): comparison slides carry text standards, no generated pictures.
    for (const s of slides) if (s.block.pair) { expect(orientationImage(`${s.block.pair}-R`)).toBeUndefined(); expect(orientationImage(`${s.block.pair}-W`)).toBeUndefined(); }
    const pictures = visuals.flatMap(v => v.references);
    expect(pictures.every(Boolean)).toBe(true);
    expect(new Set(pictures).size).toBe(pictures.length);
    expect(pictures.join(" ")).not.toMatch(/welcome|kit|portrait|ARRIVAL|magnet|ref-0[134]|ref-09|ref-1[012]|photo-record|no-access/);
    for (let i = 1; i <= 6; i++) expect(orientationImage(`PRO-${i}`)).toBeUndefined();
  });
  it("includes bilingual acceptance and rework instructions for all 14 comparisons", () => {
    const pairs = orientationSlides(ORIENTATION_SECTIONS).filter(s => s.block.pair);
    expect(Object.keys(ORIENTATION_STANDARDS)).toHaveLength(14);
    for (const { block } of pairs) {
      if (!block.pair) throw new Error("Comparison requires a pair");
      const directions = ORIENTATION_STANDARDS[block.pair];
      for (const text of Object.values(directions)) expect(text.length).toBeGreaterThan(40);
    }
  });
});
describe("orientation policy copy", () => {
  const all = Object.values(ORIENTATION_COPY).flat().map(b => `${b.body} ${b.es}`).join(" ");
  it("uses square-foot cleaning pay and current rules", () => {
    for (const v of ["$56", "$76", "$112", "$170", "$238", "$119", "$255 / $357", "(786) 829-1141", "2121 Biscayne Blvd #1562"]) expect(all).toContain(v);
    expect(all).not.toMatch(/bedroom|dormitorio/i);
  });
  it("car pay slides use the Dec 3 2026 rates", () => {
    expect(all).toContain("Car wash: $22 / $26 / $34 for a sedan / SUV / truck, 3-row or van. Full detail: $100 / $115 / $160.");
    expect(all).not.toMatch(/\$16 \/ \$20 \/ \$26|\$78 \/ \$88 \/ \$115/);
  });
  it("carries the Dec 7 uniform, pay, policy and work-flow rules in both languages", () => {
    for (const v of ["$18 small, $26 standard, $40 large", "40% of the visit price", "still pay you the full 40%", "every Friday", "+10% on everything at 50+ visits, a 4.8+ rating and 60+ days", "$25: one per member, ever", "$50 a month for your first 3 months", "50% of the visit rate", "one paid redo per member every 60 days",
      "over your own clothes", "within 7 days of leaving Tidy, or $50 per vest", "clipped to the vest", "Car door magnets are required", "wait 15 minutes", "within 7 days before or after", "same week only", "pause up to 60 days", "Same Pro every visit", "never do it",
      "100-item", "released once the visit is assigned", "10-question Visit Report", "Notes for next visit", "Issue found?", "Before and after photos are required", "member's water and power", "1099",
      "son obligatorios durante el trabajo", "$50 por chaleco", "Reporte de visita de 10 preguntas", "El mismo Pro en cada visita", "el agua y la electricidad del miembro"]) expect(all).toContain(v);
    expect(all).not.toMatch(/employee|emplead|optional|opcional/i);
  });
});

describe("W-9 is asked once", () => {
  it("readiness slide points the W-9 to Connecteam on signing day, in both languages", async () => {
    const { readFileSync } = await import("node:fs");
    const copy = readFileSync("src/lib/orientation.ts", "utf8");
    expect(copy).toContain("Your W-9 is signed in Connecteam on signing day.");
    expect(copy).toContain("Tu W-9 se firma en Connecteam el día de la firma.");
    expect(copy).not.toMatch(/no paper W-9|tax info goes to Stripe|datos fiscales van a Stripe/i);
  });
});
