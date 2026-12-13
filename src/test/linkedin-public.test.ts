import { describe, expect, it } from "vitest";
import { matchLinkedinPublic } from "../../supabase/functions/_shared/linkedin-public";

const page = (items: unknown[]) => `<html><script type="application/ld+json">${JSON.stringify({ "@graph": items })}</script></html>`;
const item = (text: string, at: string, id = "7536788133057560576") => ({ "@type": "SocialMediaPosting", datePublished: at, text, mainEntityOfPage: `https://www.linkedin.com/posts/jointidy_leadership-activity-${id}-6ATE` });
const caption = "The most important lesson so far: members are not buying a single clean or a single mow. They are buying the certainty that every visit meets the same standard.";

describe("LinkedIn public-page confirmation", () => {
  it("confirms a sent post found on the page with the same opening words and time", () => {
    expect(matchLinkedinPublic(page([item(`${caption}  More`, "2026-12-10T13:45:17.672Z")]), [{ post_id: "p1", caption, sent_at: "2026-12-10T13:45:07Z" }]))
      .toEqual([{ post_id: "p1", urn: "urn:li:activity:7536788133057560576", url: "https://www.linkedin.com/posts/jointidy_leadership-activity-7536788133057560576-6ATE" }]);
  });
  it("does not confirm different words, a different day, or a short caption", () => {
    const html = page([item(caption, "2026-12-10T13:45:17.672Z")]);
    expect(matchLinkedinPublic(html, [{ post_id: "p1", caption: caption.replace("lesson", "lessons"), sent_at: "2026-12-10T13:45:07Z" }])).toEqual([]);
    expect(matchLinkedinPublic(html, [{ post_id: "p1", caption, sent_at: "2026-12-11T13:45:07Z" }])).toEqual([]);
    expect(matchLinkedinPublic(page([item("Hello", "2026-12-10T13:45:17Z")]), [{ post_id: "p1", caption: "Hello", sent_at: "2026-12-10T13:45:07Z" }])).toEqual([]);
  });
  it("never uses one public post for two calendar posts", () => {
    const html = page([item(caption, "2026-12-10T13:45:17.672Z")]);
    expect(matchLinkedinPublic(html, [{ post_id: "p1", caption, sent_at: "2026-12-10T13:45:07Z" }, { post_id: "p2", caption, sent_at: "2026-12-10T13:46:07Z" }])).toHaveLength(1);
  });
});
