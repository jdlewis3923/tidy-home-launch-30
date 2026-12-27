import { describe, it, expect } from "vitest";
import { validateV4, V4_HAND_POSTED, V4_NEEDS_LINKEDIN, type V4Post } from "../../supabase/functions/_shared/social-v4-rules";
import content from "../../scripts/social-v4/content.json";

const url = (n: number) => `https://jointidy.co/__l5e/assets-v1/0f0f0f0f-0000-0000-0000-00000000000${n % 10}/s${n}.jpg`;
const slides = (n: number) => Array.from({ length: n }, (_, i) => ({ url: url(i), alt: "A bright living room" }));
const CAP = "A clean home on a set schedule.\nThe a regular Pro, visit after visit.\nA photo report after each one.\nSee your price: link on our page.\n\n#Pinecrest #Kendall #KendallWest";
const ig = (id: string, date: string, time: string, format: string, extra: Partial<V4Post> = {}): V4Post =>
  ({ id, channel: "meta_combined", date, time, format, caption: CAP, slides: slides(format === "carousel" ? 5 : 1), ...extra });
const li = (id: string, date: string, time: string, pillar: string, extra: Partial<V4Post> = {}): V4Post =>
  ({ id, channel: "linkedin", date, time, format: "text", pillar, caption: "We cap founding membership at 25 homes per ZIP.\n\n#HomeServices", ...extra });
const errs = (p: V4Post[]) => validateV4(p).join("\n");

describe("v4 social rules", () => {
  it("accepts the prepared Dec 14–27 drafts", () => {
    // deno-lint-ignore no-explicit-any
    const posts = (content.posts as any[]).map((p): V4Post => {
      // deno-lint-ignore no-explicit-any
      const text = (p.slides ?? []).map((s: any) => [s.eyebrow, s.title, s.line, ...(s.lines ?? []), s.sub, s.cta, s.cta_note, s.foot].filter(Boolean).join(". ")).join("\n");
      // deno-lint-ignore no-explicit-any
      return { id: p.id, channel: p.channel, date: p.date, time: p.time, format: p.format, caption: p.caption, pillar: p.pillar, slides: slides((p.slides ?? []).length), slideText: text, poll: p.poll, grass: p.grass, hasPhoto: (p.slides ?? []).some((s: any) => s.photo), holiday: p.holiday, place: p.place, cta: p.cta };
    });
    expect(posts.filter(p => p.channel === "meta_combined")).toHaveLength(12);
    expect(posts.filter(p => p.channel === "linkedin")).toHaveLength(10);
    expect(posts.filter(p => p.channel === "nextdoor")).toHaveLength(7);
    expect(posts.filter(p => p.channel === "google_business")).toHaveLength(4);
    // deno-lint-ignore no-explicit-any
    expect((content.posts as any[]).filter(p => p.channel === "nextdoor" && p.lang === "es")).toHaveLength(2);
    // This Dec 14–27 batch was written before car care went live, so its "coming soon" lines are history.
    expect(validateV4(posts).filter(e => !/car care is live/.test(e))).toEqual([]);
  });
  it("accepts a valid pair on each channel", () => {
    expect(validateV4([ig("a", "2026-12-14", "12:15", "carousel"), ig("b", "2026-12-15", "18:40", "photo"), li("c", "2026-12-14", "07:40", "Operator notes"), li("d", "2026-12-15", "12:10", "Inspiration")])).toEqual([]);
  });
  it("blocks placeholders, banned words, exact January dates and invented proof", () => {
    const c = (line: string) => errs([ig("a", "2026-12-14", "12:15", "photo", { caption: `${line}\n${CAP}` })]);
    expect(c("Visits begin {LAUNCH}.")).toMatch(/unfilled placeholder/);
    expect(c("The best clean in Miami.")).toMatch(/banned word/);
    expect(c("Visits begin January 12.")).toMatch(/exact January date/);
    expect(c("Visits begin January 2027.")).toBe("");
    expect(c("First visits begin Monday, January 11.")).toMatch(/exact January date/);
    expect(c("Founding rates end January 10.")).toBe("");
    expect(c("Las primeras visitas empiezan el lunes 11 de enero.")).toMatch(/exact January date/);
    expect(c("Visitas desde el 12 de enero.")).toMatch(/exact January date/);
    expect(c("A testimonial from a member.")).toMatch(/invented/);
    expect(c("500 homes served.")).toMatch(/invented/);
    expect(c("Car care at your door.")).not.toMatch(/car care is live/);
    expect(c("Car care, coming soon.")).toMatch(/car care is live/);
    expect(c("Call (305) 555-0100.")).toMatch(/only \(786\) 829-1141/);
  });
  it("keeps Instagram/Facebook captions link-free with one call to action and 3–5 distinct hashtags", () => {
    const c = (caption: string) => errs([ig("a", "2026-12-14", "12:15", "photo", { caption })]);
    expect(c(CAP.replace("link on our page", "jointidy.co/founding"))).toMatch(/cannot contain a jointidy\.co link/);
    expect(c(`${CAP}\nSee your price: link on our page.`)).toMatch(/exactly one call to action/);
    expect(c(CAP.replace("#KendallWest", "#Kendall"))).toMatch(/duplicated hashtag/);
    expect(c(CAP.replace(" #Kendall #KendallWest", ""))).toMatch(/3–5 hashtags/);
    expect(c("Link in bio.\n\n#a #b #c")).toMatch(/hook, substance/);
  });
  it("requires images with alt text, 4–7 carousel slides and visible grass for lawn copy", () => {
    expect(errs([ig("a", "2026-12-14", "12:15", "photo", { slides: [] })])).toMatch(/image required/);
    expect(errs([ig("a", "2026-12-14", "12:15", "photo", { slides: [{ url: url(1), alt: "" }] })])).toMatch(/alt text/);
    expect(errs([ig("a", "2026-12-14", "12:15", "carousel", { slides: slides(3) })])).toMatch(/4–7 slides/);
    expect(errs([ig("a", "2026-12-14", "12:15", "photo", { caption: `A fresh-cut lawn.\n${CAP}`, hasPhoto: true })])).toMatch(/visible grass/);
    expect(errs([ig("a", "2026-12-14", "12:15", "photo", { caption: `A fresh-cut lawn.\n${CAP}`, hasPhoto: true, grass: true })])).toBe("");
  });
  it("keeps Instagram/Facebook images free of the logo and limits text-only tiles", () => {
    expect(errs([ig("a", "2026-12-14", "12:15", "photo", { slideText: "Tidy Home Concierge" })])).toMatch(/no logo or wordmark/);
    expect(errs([ig("a", "2026-12-14", "12:15", "photo", { slideText: "jointidy.co" })])).toMatch(/no logo or wordmark/);
    expect(errs([ig("a", "2026-12-14", "12:15", "type"), ig("b", "2026-12-15", "18:40", "photo"), ig("c", "2026-12-16", "09:10", "type")])).toMatch(/at most 2 text-only tiles in 12/);
    expect(errs([ig("a", "2026-12-14", "12:15", "type"), ig("b", "2026-12-15", "18:40", "photo")])).toBe("");
  });
  it("varies format, pillar and posting minute, one post a day", () => {
    expect(errs([ig("a", "2026-12-14", "12:15", "photo"), ig("b", "2026-12-15", "18:40", "photo")])).toMatch(/same format twice in a row/);
    expect(errs([ig("a", "2026-12-14", "12:15", "photo"), ig("b", "2026-12-15", "12:15", "type")])).toMatch(/same posting minute/);
    expect(errs([ig("a", "2026-12-14", "12:15", "photo"), ig("b", "2026-12-14", "18:40", "type")])).toMatch(/two posts on one day/);
    expect(errs([li("a", "2026-12-14", "07:40", "Inspiration"), li("b", "2026-12-15", "12:10", "Inspiration")])).toMatch(/same pillar twice in a row/);
  });
  it("keeps LinkedIn to weekdays, known pillars, few links and valid polls", () => {
    expect(errs([li("a", "2026-12-19", "07:40", "Inspiration")])).toMatch(/weekdays only/);
    expect(errs([li("a", "2026-12-14", "07:40", "Sales")])).toMatch(/unknown pillar/);
    expect(errs([li("a", "2026-12-14", "07:40", "Inspiration", { caption: "Notes.\n\nMore at jointidy.co/founding" })])).toMatch(/sign-off/);
    const link = { caption: "How we plan routes: jointidy.co/founding" };
    expect(errs([li("a", "2026-12-14", "07:40", "Inspiration", link), li("b", "2026-12-15", "12:10", "Operator notes"), li("c", "2026-12-16", "08:15", "Team & hiring"), li("d", "2026-12-17", "17:30", "Operator notes", link), li("e", "2026-12-18", "09:05", "Inspiration")])).toMatch(/more than one link in five posts/);
    expect(errs([li("a", "2026-12-14", "07:40", "Inspiration", { format: "poll", poll: { question: "Q?", options: ["One"], days: 7 } })])).toMatch(/polls need 2–4 options/);
    expect(errs([li("a", "2026-12-14", "07:40", "Milestones", { format: "milestone", slides: slides(1) })])).toMatch(/added by hand/);
  });
  it("leaves no format to post by hand, and names the two that need the LinkedIn connection", () => {
    expect([...V4_HAND_POSTED]).toEqual([]);
    expect([...V4_NEEDS_LINKEDIN]).toEqual(["document", "poll"]);
  });
  describe("Nextdoor and Google Business Profile", () => {
    const ND = "Kendall neighbors, what does a lawn visit include?\n\nMowed, edged, trimmed and blown clean.\n\nHow often do you cut?\n\njointidy.co/founding?src=nd-daily";
    const nd = (id: string, date: string, place: string, extra: Partial<V4Post> = {}): V4Post => ({ id, channel: "nextdoor", date, time: "10:30", format: "photo", place, caption: ND.replace("Kendall", place), slides: slides(1), hasPhoto: true, grass: true, ...extra });
    const gb = (id: string, date: string, extra: Partial<V4Post> = {}): V4Post => ({ id, channel: "google_business", date, time: "11:30", format: "update", caption: "House cleaning in Pinecrest on a set schedule. Visits begin January 2027.", slides: slides(1), cta: { type: "LEARN_MORE", url: "https://jointidy.co/founding?src=gbp-daily" }, ...extra });
    it("accepts a neighborly Nextdoor pair and a Google pair", () => {
      expect(validateV4([nd("a", "2026-12-14", "Pinecrest"), nd("b", "2026-12-16", "Kendall"), gb("c", "2026-12-15"), gb("d", "2026-12-18", { cta: { type: "CALL" }, caption: "Questions? Call or text (786) 829-1141." })])).toEqual([]);
    });
    it("keeps Nextdoor to every 2 days, rotating neighborhoods, with a question, the link, no hashtags and no hard sell", () => {
      expect(errs([nd("a", "2026-12-14", "Pinecrest"), nd("b", "2026-12-15", "Kendall")])).toMatch(/at most every 2 days/);
      expect(errs([nd("a", "2026-12-14", "Kendall"), nd("b", "2026-12-16", "Kendall")])).toMatch(/same neighborhood twice/);
      expect(errs([nd("a", "2026-12-14", "Kendall", { caption: "Kendall neighbors, we mow.\n\njointidy.co/founding?src=nd-daily" })])).toMatch(/light question/);
      expect(errs([nd("a", "2026-12-14", "Kendall", { caption: "Kendall neighbors, how often do you cut?" })])).toMatch(/close with/);
      expect(errs([nd("a", "2026-12-14", "Kendall", { caption: ND + "\n#Kendall" })])).toMatch(/no hashtags/);
      expect(errs([nd("a", "2026-12-14", "Kendall", { caption: ND.replace("How often", "Reserve now! How often") })])).toMatch(/no hard sell/);
      expect(errs([nd("a", "2026-12-14", "Kendall", { grass: false })])).toMatch(/visible grass/);
      expect(errs([nd("a", "2026-12-24", "Kendall", { holiday: true, caption: "Happy holidays, Kendall neighbors.\n\nWhat's on your table tonight?", grass: undefined })])).toBe("");
    });
    it("keeps Google posts short, twice a week at most, with a Learn more or Call button", () => {
      expect(errs([gb("a", "2026-12-14"), gb("b", "2026-12-16"), gb("c", "2026-12-18")])).toMatch(/week of 2026-12-14: 3 posts/);
      expect(errs([gb("a", "2026-12-15", { cta: { type: "SIGN_UP", url: "https://jointidy.co/founding?src=gbp-daily" } })])).toMatch(/Learn more or Call button/);
      expect(errs([gb("a", "2026-12-15", { cta: { type: "LEARN_MORE", url: "https://jointidy.co/" } })])).toMatch(/Learn more goes to/);
      expect(errs([gb("a", "2026-12-15", { cta: { type: "CALL" } })])).toMatch(/shows \(786\) 829-1141/);
      expect(errs([gb("a", "2026-12-15", { caption: "x".repeat(750) })])).toMatch(/under 750/);
    });
    it("allows the giveaway draw date only with the rules link, and the usual copy rules still apply", () => {
      const give = "One home in 33156 wins up to $189 off the first month. Winner drawn Jan 5.";
      expect(errs([gb("a", "2026-12-15", { caption: give })])).toMatch(/link the rules/);
      expect(errs([gb("a", "2026-12-15", { caption: `${give} Rules: jointidy.co/giveaway/index.html` })])).toBe("");
      expect(errs([gb("a", "2027-01-05", { caption: `${give} Rules: jointidy.co/giveaway/index.html` })])).toMatch(/end Jan 4/);
      expect(errs([gb("a", "2026-12-15", { caption: "Visits begin January 12." })])).toMatch(/exact January date/);
      expect(errs([gb("a", "2026-12-15", { caption: "The best car care in Kendall, coming soon." })])).toMatch(/banned word[\s\S]*car care is live/);
    });
  });
});
