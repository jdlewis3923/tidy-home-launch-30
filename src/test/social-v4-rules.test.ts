import { describe, it, expect } from "vitest";
import { validateV4, V4_HAND_POSTED, V4_NEEDS_LINKEDIN, type V4Post } from "../../supabase/functions/_shared/social-v4-rules";
import content from "../../scripts/social-v4/content.json";

const url = (n: number) => `https://jointidy.co/__l5e/assets-v1/0f0f0f0f-0000-0000-0000-00000000000${n % 10}/s${n}.jpg`;
const slides = (n: number) => Array.from({ length: n }, (_, i) => ({ url: url(i), alt: "A bright living room" }));
const CAP = "A clean home on a set schedule.\nThe same Pro every visit.\nA photo report after each one.\nSee your price: link on our page.\n\n#Pinecrest #Kendall #KendallWest";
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
      return { id: p.id, channel: p.channel, date: p.date, time: p.time, format: p.format, caption: p.caption, pillar: p.pillar, slides: slides((p.slides ?? []).length), slideText: text, poll: p.poll, grass: p.grass, hasPhoto: (p.slides ?? []).some((s: any) => s.photo), holiday: p.holiday };
    });
    expect(posts.filter(p => p.channel === "meta_combined")).toHaveLength(12);
    expect(posts.filter(p => p.channel === "linkedin")).toHaveLength(10);
    expect(validateV4(posts)).toEqual([]);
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
    expect(c("A testimonial from a member.")).toMatch(/invented/);
    expect(c("500 homes served.")).toMatch(/invented/);
    expect(c("Car care at your door.")).toMatch(/car care must say/);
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
});
