import { describe, it, expect } from "vitest";
import { validateBatch, type EnginePost } from "../../supabase/functions/_shared/social-engine-rules";

const img = (n: number) => `https://jointidy.co/__l5e/assets-v1/0f0f0f0f-0000-0000-0000-00000000000${n}/p${n}.png`;
const post = (n: number, template: string, extra: Partial<EnginePost> = {}): EnginePost => ({
  channel: "meta_combined", scheduled_for: `2026-12-${String(4 + n).padStart(2, "0")}T17:30:00Z`, template,
  caption: "More life. jointidy.co/founding\n\n#TidyHome #Pinecrest #Kendall", alt: "alt", image_hash: `h${n}`, image_url: img(n), ...extra,
});

describe("social content engine rules", () => {
  it("accepts a valid varied batch", () => {
    expect(validateBatch([post(0, "quote"), post(1, "stat"), post(2, "quote")], new Set())).toEqual([]);
  });
  it("never reuses an image hash", () => {
    expect(validateBatch([post(0, "quote")], new Set(["h0"]))).toContain("meta_combined 2026-12-04: image already used");
  });
  it("blocks the same template twice in a row", () => {
    expect(validateBatch([post(0, "quote"), post(1, "quote")], new Set()).join()).toMatch(/twice in a row/);
  });
  it("allows a template at most twice a week", () => {
    expect(validateBatch([post(0, "quote"), post(1, "stat"), post(2, "quote"), post(3, "stat"), post(4, "quote")], new Set()).join()).toMatch(/more than twice in a week/);
  });
  it("accepts reserve posts with no date and skips them in the spacing rules", () => {
    expect(validateBatch([post(0, "quote"), post(1, "quote", { scheduled_for: null }), post(2, "quote", { scheduled_for: null })], new Set())).toEqual([]);
  });
  it("blocks best, cheaper, easy, #1 and backup, but allows a New Year greeting", () => {
    const cap = (c: string) => validateBatch([post(0, "quote", { caption: `${c} jointidy.co/founding\n\n#a #b #c` })], new Set()).join();
    for (const word of ["The best clean", "Cheaper than most", "Super easy", "Miami's #1 service", "A backup Pro", "Our new service"]) expect(cap(word)).toMatch(/banned word/);
    expect(cap("Happy New Year from Tidy.")).toBe("");
  });
  it("allows only (786) 829-1141 as a phone number", () => {
    const cap = (c: string) => validateBatch([post(0, "quote", { caption: `${c} jointidy.co/founding\n\n#a #b #c` })], new Set()).join();
    expect(cap("Call (305) 240-4465.")).toMatch(/only \(786\) 829-1141/);
    expect(cap("Call or text (786) 829-1141.")).toBe("");
  });
  it("rejects banned words, expired promos, missing CTA and posts without images", () => {
    const e = validateBatch([post(0, "quote", { caption: "Launching soon! TIDY50 #a #b #c", image_url: "" })], new Set()).join();
    expect(e).toMatch(/banned word/); expect(e).toMatch(/expired promo/); expect(e).toMatch(/CTA/); expect(e).toMatch(/image required/);
  });
});
