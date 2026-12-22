import { describe, expect, it } from "vitest";
import { CONV_SLOTS, convLink, proNamedFirst, validateConversion, type ConvImage, type ConvPost } from "../../supabase/functions/_shared/social-conversion-rules";

const H = (c: string) => c.repeat(64);
const img = (c: string, over: Partial<ConvImage> = {}): ConvImage => ({ url: `https://jointidy.co/__l5e/assets-v1/0a1b2c3d-0000-4000-8000-00000000000${c}/tidy-cur-${c}.jpg`, hash: H(c), alt: "A family at home", photo: `https://www.pexels.com/photo/family-at-home-10${c}/`, people: true, ...over });
const fb = (over: Partial<ConvPost> = {}): ConvPost => ({
  id: "fb1214pm", channel: "facebook", date: "2026-12-14", slot: "pm", time: CONV_SLOTS.facebook.pm, lang: "en", angle: "guarantee", layout: "people",
  caption: `Not right, we come back within 48 hours, free.\n\nSee your price: ${convLink("facebook", "pm")}`, images: [img("a")], ...over,
});
const nd = (over: Partial<ConvPost> = {}): ConvPost => ({
  id: "nd1214pm", channel: "nextdoor", date: "2026-12-14", slot: "pm", time: CONV_SLOTS.nextdoor.pm, lang: "en", angle: "prices", layout: "text",
  caption: `Pinecrest neighbors: cleaning from $139 a month.\n\nSee your price: ${convLink("nextdoor", "pm")}`, images: [], ...over,
});

describe("curated twice-daily post rules", () => {
  it("accepts a Facebook photo post and a text-only Nextdoor post", () => {
    expect(validateConversion([fb(), nd()])).toEqual([]);
  });
  it("every Nextdoor post names the neighborhood and ends with its tagged reserve link", () => {
    expect(validateConversion([nd({ caption: "Pinecrest neighbors: cleaning from $139 a month." })]).join()).toContain("end with jointidy.co/founding?src=nd-pm");
    expect(validateConversion([nd({ caption: `Cleaning from $139.\n\n${convLink("nextdoor", "pm")}` })]).join()).toContain("name the neighborhood");
    expect(convLink("nextdoor", "am")).toBe("jointidy.co/founding?src=nd-am");
  });
  it("Instagram says link in bio with the founding address and 3–5 hashtags", () => {
    const ig = (caption: string) => fb({ id: "ig1214am", channel: "instagram", slot: "am", time: CONV_SLOTS.instagram.am, caption });
    expect(validateConversion([ig("You get the weekend.\n\nReserve free: link in bio, or jointidy.co/founding\n\n#Pinecrest #Kendall #Miami")])).toEqual([]);
    expect(validateConversion([ig("You get the weekend.\n\njointidy.co/founding\n\n#Pinecrest #Kendall #Miami")]).join()).toContain("link in bio");
    expect(validateConversion([ig("You get the weekend.\n\nLink in bio: jointidy.co/founding\n\n#Pinecrest")]).join()).toContain("3–5 hashtags");
  });
  it("LinkedIn may go without a link; Google carries it on a Book or Learn more button", () => {
    const li = fb({ id: "li1214pm", channel: "linkedin", time: CONV_SLOTS.linkedin.pm, caption: "How a Tidy Pro joins the Tidy team." });
    expect(validateConversion([li])).toEqual([]);
    const gb = fb({ id: "gb1214pm", channel: "google_business", time: CONV_SLOTS.google_business.pm, caption: "Lawn care in Kendall from $45 a month.", cta: { type: "BOOK", url: "https://jointidy.co/founding?src=gbp-pm" } });
    expect(validateConversion([gb])).toEqual([]);
    expect(validateConversion([{ ...gb, cta: { type: "CALL", url: "" } }]).join()).toContain("Google button");
    expect(validateConversion([{ ...gb, caption: "Lawn care in Kendall. jointidy.co/founding" }]).join()).toContain("on the button");
  });
  it.each(["vetted", "our staff", "an employee", "the best", "easy", "cheaper", "launching", "a new service", "#1", "coming soon"])("refuses %s", word => {
    expect(validateConversion([fb({ caption: `We are ${word}.\n\n${convLink("facebook", "pm")}` })]).join()).toContain("banned word");
  });
  it("no date may be named except the founding-rate deadline, and car care is never offered for booking", () => {
    expect(validateConversion([fb({ caption: `First visits begin Monday, January 11.\n\n${convLink("facebook", "pm")}` })]).join()).toContain("no date may be named");
    expect(validateConversion([fb({ caption: `Now booking. Founding rates end January 10.\n\n${convLink("facebook", "pm")}` })])).toEqual([]);
    expect(validateConversion([fb({ caption: `Starts January 12.\n\n${convLink("facebook", "pm")}` })]).join()).toContain("no date may be named");
    expect(validateConversion([fb({ caption: `Book your car care today.\n\n${convLink("facebook", "pm")}` })]).join()).toContain("car care");
  });
  it("Tidy Pro on first mention, your Pro afterwards", () => {
    expect(proNamedFirst("The same Tidy Pro every visit. Your Pro learns your home.")).toBe(true);
    expect(proNamedFirst("El mismo Pro de Tidy. Tu Pro conoce tu casa.")).toBe(true);
    expect(proNamedFirst("Your Pro arrives on time.")).toBe(false);
  });
  it("no two posts in a row on a channel share a layout, including the post already on the calendar", () => {
    const next = fb({ id: "fb1215am", date: "2026-12-15", slot: "am", time: CONV_SLOTS.facebook.am, angle: "who", caption: `Who comes to my home?\n\n${convLink("facebook", "am")}`, images: [img("b")] });
    expect(validateConversion([fb(), next]).join()).toContain("same layout as the previous facebook post");
    expect(validateConversion([fb(), { ...next, layout: "headline" }])).toEqual([]);
    expect(validateConversion([fb()], new Set(), { facebook: "people" }).join()).toContain("same layout");
  });
  it("no angle and no image repeats on the same day across channels", () => {
    const other = nd({ angle: "guarantee" });
    expect(validateConversion([fb(), other]).join()).toContain("angle already used that day");
    const ig = fb({ id: "ig1214pm", channel: "instagram", time: CONV_SLOTS.instagram.pm, angle: "review", layout: "quote", caption: "Reserve free: link in bio, or jointidy.co/founding\n\n#Pinecrest #Kendall #Miami" });
    expect(validateConversion([fb(), ig]).join()).toContain("repeated image");
    expect(validateConversion([fb()], new Set([H("a")])).join()).toContain("already used");
  });
  it("at least half of the image posts show real people", () => {
    expect(validateConversion([fb({ layout: "result", images: [img("a", { people: false })] })]).join()).toContain("at least half");
  });
  it("carousels need several images, text posts none, and Instagram/Facebook images carry no logo", () => {
    expect(validateConversion([fb({ layout: "carousel" })]).join()).toContain("2–10 images");
    expect(validateConversion([fb({ layout: "text", images: [] })]).join()).toContain("text-only posts are for Nextdoor and LinkedIn");
    expect(validateConversion([fb({ images: [img("a", { text: "jointidy.co" })] })]).join()).toContain("no logo");
    expect(validateConversion([fb({ images: [img("a", { photo: "made-up" })] })]).join()).toContain("photo source");
  });
});
