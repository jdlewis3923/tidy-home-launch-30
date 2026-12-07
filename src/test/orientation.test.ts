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
    expect(slides.filter(s => s.block.pair)).toHaveLength(15);
  });
  it("uses reference compositions, a photographic opener and all 44 reference photos once", () => {
    const slides = orientationSlides(ORIENTATION_SECTIONS);
    const visuals = slides.map(s => orientationVisual(s.block, s.section.id, s.index));
    expect(new Set(visuals.map(v => v.tone)).size).toBe(4);
    expect(new Set(visuals.map(v => v.layout)).size).toBeGreaterThanOrEqual(18);
    expect(visuals[0].layout).toBe("opener");
    expect(visuals[0].image).toContain("reference-welcome");
    for (const layout of ["opener", "pillars", "relationship", "gates", "coverage", "kit", "comparison", "timeline", "philosophy", "purpose", "finale"]) {
      expect(visuals.some(v => v.layout === layout)).toBe(true);
    }
    const images = visuals.flatMap((v,i) => slides[i].block.pair ? [orientationImage(`${slides[i].block.pair}-R`),orientationImage(`${slides[i].block.pair}-W`)] : v.image ? [v.image] : []);
    expect(new Set(images).size).toBe(images.length);
    const referenceImages = visuals.flatMap((v,i) => slides[i].block.pair ? [orientationImage(`${slides[i].block.pair}-R`),orientationImage(`${slides[i].block.pair}-W`)] : v.references);
    expect(referenceImages).toHaveLength(44);
    expect(new Set(referenceImages).size).toBe(44);
    expect(orientationImage("PRO-5")).toContain("complete-kit");
    expect(orientationImage("PRO-1")).toContain("reference-welcome");
  });
  it("includes bilingual acceptance and rework instructions for all 15 comparisons", () => {
    const pairs = orientationSlides(ORIENTATION_SECTIONS).filter(s => s.block.pair);
    expect(Object.keys(ORIENTATION_STANDARDS)).toHaveLength(15);
    for (const { block } of pairs) {
      if (!block.pair) throw new Error("Comparison requires a pair");
      const directions = ORIENTATION_STANDARDS[block.pair];
      for (const text of Object.values(directions)) expect(text.length).toBeGreaterThan(40);
      expect(orientationImage(`${block.pair}-R`)).toContain("/hd/");
      expect(orientationImage(`${block.pair}-W`)).toContain("/hd/");
    }
    for (let i = 1; i <= 6; i++) expect(orientationImage(`PRO-${i}`)).toContain("/hd/");
  });
});
describe("orientation policy copy", () => {
  const all = Object.values(ORIENTATION_COPY).flat().map(b => `${b.body} ${b.es}`).join(" ");
  it("uses square-foot cleaning pay and current rules", () => {
    for (const v of ["$56", "$76", "$112", "$170", "$238", "$119", "$255 / $357", "(786) 829-1141", "2121 Biscayne Blvd #1562"]) expect(all).toContain(v);
    expect(all).not.toMatch(/bedroom|dormitorio/i);
  });
  it("carries the Dec 7 uniform, pay, policy and work-flow rules in both languages", () => {
    for (const v of ["$18 small, $26 standard, $40 large", "40% of the visit price", "still pay you the full 40%", "every Friday", "+10% on everything at 50+ visits, a 4.8+ rating and 60+ days", "$25: one per member, ever", "$50 a month for your first 3 months", "50% of the visit rate", "one paid redo per member every 60 days",
      "over your own clothes", "within 7 days of leaving Tidy, or $50 per vest", "clipped to the vest", "Car door magnets are required", "wait 15 minutes", "within 7 days before or after", "same week only", "pause up to 60 days", "Same Pro every visit", "never do it",
      "100-item", "released once the visit is assigned", "10-question Visit Report", "Notes for next visit", "Issue found?", "Before and after photos are required", "member's water and power", "1099",
      "son obligatorios durante el trabajo", "$50 por chaleco", "Reporte de visita de 10 preguntas", "El mismo Pro en cada visita", "el agua y la electricidad del miembro"]) expect(all).toContain(v);
    expect(all).not.toMatch(/employee|emplead|optional|opcional/i);
  });
});
