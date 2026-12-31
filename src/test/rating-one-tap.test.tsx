import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import { ratingEmail, rateStarUrl, RATING_LINE } from "../../supabase/functions/_shared/rating-email";
import { GOOGLE_REVIEW_URL as SERVER_GOOGLE } from "../../supabase/functions/_shared/review-request";
import { GOOGLE_REVIEW_URL, ratingLink, thanksView } from "@/lib/rating";

const invoke = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }) }, functions: { invoke: (...a: unknown[]) => invoke(...a) }, from: () => ({ select: () => ({ eq: () => ({ neq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) }) } }));
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ t: (s: string) => s, language: "en" }) }));
vi.mock("@/lib/tracking", () => ({ pushEvent: vi.fn() }));
vi.mock("@/components/TidyLogo", () => ({ default: () => null }));

const TOKEN = "0123456789abcdef0123456789abcdef";

describe("rating email: one tap", () => {
  it.each(["en", "es"] as const)("%s: five star links, a button that only opens the picker, no separate guarantee box", (lang) => {
    const { html, subject } = ratingEmail({ first: "Maria", token: TOKEN, lang, service: "cleaning" });
    for (let n = 1; n <= 5; n++) expect(html).toContain(`href="https://jointidy.co/rate?v=${TOKEN}&s=${n}"`);
    expect(html.match(new RegExp(`rate\\?v=${TOKEN}&s=[1-5]"`, "g"))).toHaveLength(5);
    // The approved V3 design (Dec 22 2026) carries no separate guarantee line; the /rate page offers the fix request.
    void RATING_LINE;
    expect(html).not.toMatch(/Rate your visit|The 48-hour guarantee\.|Something wasn't right<|\/redo\?t=/);
    // The button never records a rating by itself (Dec 24 2026 fix): it opens the picker, no star in its link.
    expect(html).toContain(`href="https://jointidy.co/rate?v=${TOKEN}"`);
    expect(html.match(new RegExp(`rate\\?v=${TOKEN}&s=5`, "g"))).toHaveLength(1);
    expect(subject).toBe(lang === "es" ? "¿Cómo te fue con tu visita de Tidy?" : "How was your Tidy visit?");
    expect(html).toContain(`<html lang="${lang}"`);
  });
  it("Spanish uses tú and never usted", () => {
    const { html } = ratingEmail({ first: "Maria", token: TOKEN, lang: "es" });
    expect(html).toContain("Tu opinión nos ayuda");
    expect(html).not.toMatch(/\b(usted|su Pro|califíquela|avísenos)\b/i);
  });
  it("each service gets its own photo under the same headline", () => {
    expect(ratingEmail({ token: TOKEN, lang: "en", service: "lawn" }).html).toContain("hero-10-en-lawn.jpg");
    expect(ratingEmail({ token: TOKEN, lang: "es", service: "car" }).html).toContain("hero-10-es-car.jpg");
    const cleaning = ratingEmail({ token: TOKEN, lang: "en", service: "cleaning" }).html;
    expect(cleaning).toContain("hero-10-en.jpg");
    expect(cleaning).not.toMatch(/hero-10-en-(lawn|car)/);
  });
  it("star links are read back by the page", () => {
    const link = ratingLink(new URL(rateStarUrl(TOKEN, 4)).searchParams);
    expect(link).toMatchObject({ token: TOKEN, stars: 4, jobId: "" });
    expect(ratingLink(new URLSearchParams("v=job-123&s=9"))).toMatchObject({ token: "", stars: 0, jobId: "job-123" });
    expect(ratingLink(new URLSearchParams(`t=${TOKEN}`))).toMatchObject({ token: TOKEN, stars: 0 });
  });
  it("4–5 stars share, 1–3 stars fix; the page and the server use the same verified Google link", () => {
    expect([1, 2, 3, 4, 5].map(thanksView)).toEqual(["fix", "fix", "fix", "share", "share"]);
    expect(GOOGLE_REVIEW_URL).toBe(SERVER_GOOGLE);
    expect(GOOGLE_REVIEW_URL).toContain("writereview?placeid=");
  });
});

describe("/rate thank-you page", () => {
  beforeEach(() => invoke.mockReset());
  const open = async (stars: number, reply: Record<string, unknown> = {}) => {
    invoke.mockImplementation(async (name: string) => name === "submit-visit-rating"
      ? { data: { ok: true, matched: false, stars, rating_id: "11111111-1111-4111-8111-111111111111", followup_token: "ft", ...reply }, error: null }
      : { data: { ok: true, window_open: true, included_items: [] }, error: null });
    const { default: Rate } = await import("@/pages/Rate");
    render(<HelmetProvider><QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[`/rate?v=${TOKEN}&s=${stars}`]}><Rate /></MemoryRouter></QueryClientProvider></HelmetProvider>);
    // Opening the link (as a mail scanner does) saves nothing; the star is only preselected.
    expect(screen.getByLabelText(`${stars} stars`).getAttribute("aria-pressed")).toBe("true");
    await new Promise((r) => setTimeout(r, 0));
    expect(invoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(screen.getByTestId("rate-thanks")).toBeTruthy());
  };
  it("opening the link records nothing; Send records the chosen star once, with the visit token", async () => {
    await open(5);
    const calls = invoke.mock.calls.filter((c) => c[0] === "submit-visit-rating");
    expect(calls).toHaveLength(1);
    expect(calls[0][1].body).toMatchObject({ stars: 5, rate_token: TOKEN, source: "email_star" });
  });
  it("5 stars: thank you and the Google button, which is remembered when tapped", async () => {
    await open(5);
    expect(screen.getByText("Thank you!")).toBeTruthy();
    const google = screen.getByTestId("rate-google");
    expect(google.textContent).toBe("Share it on Google");
    expect(google.getAttribute("href")).toBe(GOOGLE_REVIEW_URL);
    fireEvent.click(google);
    await waitFor(() => expect(invoke.mock.calls.some((c) => c[1]?.body?.google_click === true)).toBe(true));
  });
  it.each([1, 2, 3])("%s stars: the fix request, and Google is still offered (no review gating)", async (stars) => {
    await open(stars);
    expect(screen.getByText("We'll make it right")).toBeTruthy();
    expect(screen.getByTestId("rate-thanks").getAttribute("data-view")).toBe("fix");
    const google = screen.getByTestId("rate-google");
    expect(google.textContent).toBe("or leave a Google review");
    expect(google.getAttribute("href")).toBe(GOOGLE_REVIEW_URL);
  });
  it("a second tap shows the rating saved first", async () => {
    await open(1, { stars: 5, already_rated: true });
    expect(screen.getByText("Thank you!")).toBeTruthy();
    expect(screen.getByText("Your rating for this visit is already saved.")).toBeTruthy();
  });
  it("a verified low rating opens the redo request for that visit", async () => {
    await open(2, { matched: true });
    await waitFor(() => expect(invoke.mock.calls.some((c) => String(c[0]).startsWith(`redo-request?t=${TOKEN}`))).toBe(true));
  });
});
