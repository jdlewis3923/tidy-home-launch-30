import { describe, expect, it } from "vitest";
import { CONV_CTA, CONV_SLOTS, convLink, proNamedFirst, validateConversion, type ConvPost } from "../../supabase/functions/_shared/social-conversion-rules";

const H = (c: string) => c.repeat(64);
const post = (over: Partial<ConvPost> = {}): ConvPost => ({
  id: "li1214pm", channel: "linkedin", date: "2026-12-14", slot: "pm", time: CONV_SLOTS.linkedin.pm, lang: "en", angle: "rate",
  caption: `The founding rate never rises.\n\n${CONV_CTA.en} ${convLink("linkedin", "pm")}`,
  image_url: "https://jointidy.co/__l5e/assets-v1/0a1b2c3d-0000-4000-8000-000000000001/tidy-conv-li1214pm.jpg", image_hash: H("a"), alt: "A family at home", photo: "123456", ...over,
});

describe("twice-daily conversion post rules", () => {
  it("accepts a post that ends on the reserve call to action with its tagged link", () => {
    expect(validateConversion([post()])).toEqual([]);
  });
  it("every post needs the reserve call to action and exactly its own src link", () => {
    expect(validateConversion([post({ caption: "The founding rate never rises." })]).join()).toContain("reserve call to action");
    expect(validateConversion([post({ caption: `Hi.\n\n${CONV_CTA.en} jointidy.co/founding?src=li-am` })]).join()).toContain("exactly one link");
    expect(convLink("nextdoor", "pm")).toBe("jointidy.co/founding?src=nd-pm");
  });
  it.each(["vetted", "our staff", "an employee", "the best", "easy", "cheaper", "launching", "a new service", "#1", "coming soon"])("refuses %s", word => {
    expect(validateConversion([post({ caption: `We are ${word}.\n\n${CONV_CTA.en} ${convLink("linkedin", "pm")}` })]).join()).toContain("banned word");
  });
  it("only January 11 may be named", () => {
    expect(validateConversion([post({ caption: `First visits begin Monday, January 11.\n\n${CONV_CTA.en} ${convLink("linkedin", "pm")}` })])).toEqual([]);
    expect(validateConversion([post({ caption: `Starts January 12.\n\n${CONV_CTA.en} ${convLink("linkedin", "pm")}` })]).join()).toContain("January 11");
    expect(validateConversion([post({ lang: "es", caption: `Empezamos el 11 de enero.\n\n${CONV_CTA.es} ${convLink("linkedin", "pm")}` })])).toEqual([]);
  });
  it("Tidy Pro on first mention, your Pro afterwards", () => {
    expect(proNamedFirst("The same Tidy Pro every visit. Your Pro learns your home.")).toBe(true);
    expect(proNamedFirst("El mismo Pro de Tidy. Tu Pro conoce tu casa.")).toBe(true);
    expect(proNamedFirst("Your Pro arrives on time.")).toBe(false);
  });
  it("never repeats an image or a caption, including images already on the calendar", () => {
    const again = post({ id: "li1215am", date: "2026-12-15", slot: "am", time: CONV_SLOTS.linkedin.am, caption: `Other.\n\n${CONV_CTA.en} ${convLink("linkedin", "am")}` });
    expect(validateConversion([post(), again]).join()).toContain("repeated image");
    expect(validateConversion([post()], new Set([H("a")])).join()).toContain("already used");
  });
  it("Instagram images show people and carry no logo; lawn copy needs visible grass", () => {
    const ig = post({ id: "ig1214pm", channel: "meta_combined", time: CONV_SLOTS.meta_combined.pm, caption: `Lawn care from $45 a month.\n\n${CONV_CTA.en}\n${convLink("meta_combined", "pm")}\n\n#Pinecrest #Kendall #LawnCare` });
    const errs = validateConversion([ig]).join();
    expect(errs).toContain("real people"); expect(errs).toContain("visible grass");
    expect(validateConversion([{ ...ig, people: true, grass: true }])).toEqual([]);
    expect(validateConversion([{ ...ig, people: true, grass: true, slideText: "TIDY® HOME CONCIERGE" }]).join()).toContain("no logo");
  });
  it("Google posts stay short and put the link on a Book or Learn more button", () => {
    const gb = post({ id: "gb1214pm", channel: "google_business", time: CONV_SLOTS.google_business.pm, caption: `One membership. One bill.\n\n${CONV_CTA.en} tap the button below.`, cta: { type: "BOOK", url: "https://jointidy.co/founding?src=gbp-pm" } });
    expect(validateConversion([gb])).toEqual([]);
    expect(validateConversion([{ ...gb, cta: { type: "SIGN_UP", url: "https://jointidy.co/founding?src=gbp-pm" } }]).join()).toContain("Google button");
  });
  it("car care is never offered for booking", () => {
    expect(validateConversion([post({ caption: `Book your car care today.\n\n${CONV_CTA.en} ${convLink("linkedin", "pm")}` })]).join()).toContain("car care cannot");
  });
});
