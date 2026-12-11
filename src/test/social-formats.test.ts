import { describe, it, expect } from "vitest";
import { carouselSlideUrls, combinedHash, fbMultiPhotoPost, fbUnpublishedPhoto, igCarouselChild, igCarouselParent, linkedinDocumentPost, linkedinDocumentTitle, linkedinGatewayPath, linkedinPollPost, linkedinText, pollAsText } from "../../supabase/functions/_shared/social-formats";

const slide = (n: number) => ({ url: `https://jointidy.co/__l5e/assets-v1/cfb002ed-8696-4cfe-8f37-bc710777adfd/tidy-v4-ig01-0${n}.jpg`, alt: `Slide ${n}` });
const poll = { question: "When you add routes, what strains first?", options: ["Recruiting", "Scheduling", "Quality control", "Customer communication"], days: 7 };

describe("Instagram and Facebook carousels", () => {
  it("keeps slides in their approved order", () => {
    expect(carouselSlideUrls([slide(1), slide(2), slide(3)])).toEqual([slide(1).url, slide(2).url, slide(3).url]);
  });
  it("refuses a single slide, more than ten, a repeat, or an image that is not stored with us", () => {
    expect(() => carouselSlideUrls([slide(1)])).toThrow(/2 to 10/);
    expect(() => carouselSlideUrls(null)).toThrow(/2 to 10/);
    expect(() => carouselSlideUrls(Array.from({ length: 11 }, (_, i) => ({ url: slide(1).url.replace("01.jpg", `${i + 10}.jpg`) })))).toThrow(/2 to 10/);
    expect(() => carouselSlideUrls([slide(1), slide(1)])).toThrow(/repeat/);
    expect(() => carouselSlideUrls([slide(1), { url: "https://example.com/a.jpg" }])).toThrow(/stored JPEG/);
  });
  it("gives a set of slides one fingerprint that changes with the slides or their order", async () => {
    const a = await combinedHash(["x", "y"]);
    expect(a).toHaveLength(64);
    expect(await combinedHash(["x", "y"])).toBe(a);
    expect(await combinedHash(["y", "x"])).not.toBe(a);
  });
  it("builds the Instagram carousel: each slide as an item, then one post holding them in order with the caption", () => {
    expect(igCarouselChild(slide(1).url)).toEqual({ image_url: slide(1).url, is_carousel_item: "true" });
    expect(igCarouselParent(["1", "2", "3"], "Caption")).toEqual({ media_type: "CAROUSEL", children: "1,2,3", caption: "Caption" });
  });
  it("builds the Facebook multi-photo post: hidden uploads first, then one post attaching them in order", () => {
    expect(fbUnpublishedPhoto(slide(1).url)).toEqual({ url: slide(1).url, published: "false" });
    expect(fbUnpublishedPhoto(slide(1).url, true).temporary).toBe("true");
    expect(fbMultiPhotoPost(["11", "22"], "Caption")).toEqual({ message: "Caption", "attached_media[0]": '{"media_fbid":"11"}', "attached_media[1]": '{"media_fbid":"22"}' });
    expect(fbMultiPhotoPost(["11"], "Caption", false).published).toBe("false");
  });
});

describe("LinkedIn poll and document posts", () => {
  it("builds a poll with the question, the options in order and a 7-day run", () => {
    const p = linkedinPollPost("urn:li:organization:1", "A question for people who run field teams.", poll);
    expect(p.author).toBe("urn:li:organization:1");
    expect(p.lifecycleState).toBe("PUBLISHED");
    expect(p.content.poll).toEqual({ question: poll.question, options: poll.options.map(text => ({ text })), settings: { duration: "SEVEN_DAYS" } });
  });
  it("refuses a poll LinkedIn would reject", () => {
    expect(() => linkedinPollPost("a", "c", { ...poll, options: ["One"] })).toThrow(/2 to 4/);
    expect(() => linkedinPollPost("a", "c", { ...poll, options: ["One", "x".repeat(31)] })).toThrow(/30 characters/);
    expect(() => linkedinPollPost("a", "c", { ...poll, days: 5 })).toThrow(/1, 3, 7 or 14/);
  });
  it("falls back to a text post that is the approved caption plus the options, with the question never doubled", () => {
    expect(pollAsText("A question.\n\nWhen you add routes, what strains first?", poll)).toBe("A question.\n\nWhen you add routes, what strains first?\n\n- Recruiting\n- Scheduling\n- Quality control\n- Customer communication");
    expect(pollAsText("A question.", poll)).toBe("A question.\n\nWhen you add routes, what strains first?\n\n- Recruiting\n- Scheduling\n- Quality control\n- Customer communication");
  });
  it("builds a document post that points at the uploaded PDF with the cover headline as its title", () => {
    const title = linkedinDocumentTitle([{ url: "u", alt: "Navy card with the words: Standards. How we review a visit." }]);
    expect(title).toBe("How we review a visit");
    expect(linkedinDocumentTitle([{ url: "u", alt: "Navy card with the words: Operator notes. We price the grass, not the lot." }])).toBe("We price the grass, not the lot");
    expect(linkedinDocumentTitle(null)).toBe("Tidy Home Concierge");
    expect(linkedinDocumentPost("urn:li:organization:1", "Text", "urn:li:document:D5510AQ", title).content).toEqual({ media: { title, id: "urn:li:document:D5510AQ" } });
    expect(() => linkedinDocumentPost("a", "c", "", title)).toThrow(/reference missing/);
  });
  it("keeps brackets and symbols literal in LinkedIn text and leaves hashtags alone", () => {
    expect(linkedinText("Call (786) 829-1141 #Miami")).toBe("Call \\(786\\) 829-1141 #Miami");
  });
  it("only sends a PDF to a LinkedIn upload address", () => {
    expect(linkedinGatewayPath("https://api.linkedin.com/mediaUpload/abc?x=1")).toBe("mediaUpload/abc?x=1");
    expect(() => linkedinGatewayPath("https://example.com/upload")).toThrow(/Unexpected/);
  });
});
