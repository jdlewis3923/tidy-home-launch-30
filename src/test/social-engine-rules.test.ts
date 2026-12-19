import { describe, it, expect } from "vitest";
import { reviewFlags, validateBatch, type EnginePost } from "../../supabase/functions/_shared/social-engine-rules";

const img = (n: number) => `https://jointidy.co/__l5e/assets-v1/0f0f0f0f-0000-0000-0000-00000000000${n}/p${n}.png`;
const post = (n: number, template: string, extra: Partial<EnginePost> = {}): EnginePost => ({
  channel: "meta_combined", scheduled_for: `2026-12-${String(4 + n).padStart(2, "0")}T17:30:00Z`, template,
  caption: "More life. See your price: link on our page.\n\n#TidyHome #Pinecrest #Kendall", alt: "alt", image_hash: `h${n}`, image_url: img(n), ...extra,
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
    const cap = (c: string) => validateBatch([post(0, "quote", { caption: `${c} See your price: link on our page.\n\n#a #b #c` })], new Set()).join();
    for (const word of ["The best clean", "Cheaper than most", "Super easy", "Miami's #1 service", "A backup Pro", "Our new service"]) expect(cap(word)).toMatch(/banned word/);
    expect(cap("Happy New Year from Tidy.")).toBe("");
  });
  it("never lets car care say coming soon (car care is live), and still blocks other launch words", () => {
    const cap = (c: string) => validateBatch([post(0, "quote", { caption: `${c} See your price: link on our page.\n\n#a #b #c` })], new Set()).join();
    for (const c of ["Cleaning, lawn and car care on one plan.", "Mobile detailing at your door.", "A car wash in your driveway.", "Cuidado del Auto en tu casa."]) expect(cap(c)).toBe("");
    expect(cap("Car care is coming soon.")).toMatch(/car care is live/);
    expect(cap("Cuidado del Auto: próximamente.")).toMatch(/car care is live/);
    expect(cap("Cleaning and lawn care, coming soon to more homes.")).toBe("");
    for (const c of ["Now open in Kendall.", "Launching in Pinecrest.", "Our new car care, from $149/mo."]) expect(cap(c)).toMatch(/banned word/);
  });
  it("allows only (786) 829-1141 as a phone number", () => {
    const cap = (c: string) => validateBatch([post(0, "quote", { caption: `${c} See your price: link on our page.\n\n#a #b #c` })], new Set()).join();
    expect(cap("Call (305) 240-4465.")).toMatch(/only \(786\) 829-1141/);
    expect(cap("Call or text (786) 829-1141.")).toBe("");
  });
  it("rejects banned words, expired promos, missing CTA and posts without images", () => {
    const e = validateBatch([post(0, "quote", { caption: "Launching soon! TIDY50 #a #b #c", image_url: "" })], new Set()).join();
    expect(e).toMatch(/banned word/); expect(e).toMatch(/expired promo/); expect(e).toMatch(/CTA/); expect(e).toMatch(/image required/);
  });
  it("never allows a jointidy.co link on Facebook + Instagram, and requires it on LinkedIn", () => {
    const run = (channel: string, caption: string) => validateBatch([post(0, "quote", { channel, caption: `${caption}\n\n#a #b #c` })], new Set()).join();
    expect(run("meta_combined", "More life. jointidy.co/founding")).toMatch(/cannot contain a jointidy\.co link/);
    expect(run("meta_combined", "More life. See your price: link on our page.")).toBe("");
    expect(run("meta_combined", "Más vida. Mira tu precio: enlace en nuestra página.")).toBe("");
    expect(run("meta_combined", "More life.")).toMatch(/CTA must say/);
    expect(run("linkedin", "More life. jointidy.co/founding")).toBe("");
    expect(run("linkedin", "More life. See your price: link on our page.")).toMatch(/CTA must link/);
  });
  it("flags lawn copy for review unless the photo shows grass", () => {
    const lawn = { caption: "Curb appeal, every week. See your price: link on our page.\n\n#a #b #c" };
    expect(reviewFlags([post(0, "tip", { ...lawn, alt: "A kitchen counter" })])).toEqual(["meta_combined 2026-12-04: lawn copy needs a photo with visible grass"]);
    expect(reviewFlags([post(0, "tip", { ...lawn, alt: "Front lawn with edged grass" })])).toEqual([]);
    expect(reviewFlags([post(0, "tip", { ...lawn, alt: "A kitchen counter", grass_visible: true })])).toEqual([]);
    for (const word of ["Fresh grass.", "We mow weekly.", "Clean edging.", "A tidy lawn.", "Tu grama, lista."]) expect(reviewFlags([post(0, "tip", { caption: word, alt: "A sofa" })])).toHaveLength(1);
    expect(reviewFlags([post(0, "tip", { alt: "A sofa" })])).toEqual([]);
  });
  it("holds Nextdoor and Google posts to their own link, length and giveaway rules", () => {
    const run = (channel: string, caption: string, extra: Record<string, unknown> = {}) => validateBatch([post(0, "tip", { channel, caption, ...extra })], new Set()).join();
    expect(run("nextdoor", "Hi Kendall neighbors. https://jointidy.co/founding?src=nd-daily")).toBe("");
    expect(run("nextdoor", "Hi Kendall neighbors. jointidy.co/founding")).toMatch(/Nextdoor posts must link/);
    const gbp = { cta_url: "https://jointidy.co/founding?src=gbp-daily" };
    expect(run("google_business", "House cleaning Pinecrest.", gbp)).toBe("");
    expect(run("google_business", "House cleaning Pinecrest.")).toMatch(/Google button must be SIGN_UP/);
    expect(run("google_business", "x".repeat(750), gbp)).toMatch(/under 750 characters/);
    expect(run("google_business", "Giveaway: one home wins.", gbp)).toMatch(/must link the rules/);
    expect(run("google_business", "Sorteo. Reglas: jointidy.co/giveaway/index.html", { ...gbp, scheduled_for: "2027-01-05T16:30:00Z" })).toMatch(/end Jan 4/);
    expect(run("google_business", "Giveaway. Rules: jointidy.co/giveaway/index.html", { ...gbp, scheduled_for: "2027-01-04T16:30:00Z" })).toBe("");
    expect(run("nextdoor", "The best cleaning. https://jointidy.co/founding?src=nd-daily")).toMatch(/banned word/);
  });
});
