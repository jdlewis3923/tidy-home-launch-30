import { describe, expect, it } from "vitest";
import { channelLines, channelOf } from "../../supabase/functions/_shared/traffic-pace";

const FB = "Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/450.0]";
describe("report channel split", () => {
  it("classifies sources", () => {
    expect(channelOf("hanger-foot", null)).toBe("hanger");
    expect(channelOf("meta-lead-es", FB)).toBe("form");
    expect(channelOf("meta-es-blue-pricing", "Chrome")).toBe("ads");
    expect(channelOf(null, FB)).toBe("ads");
    expect(channelOf(null, "Chrome")).toBe("other");
  });
  it("counts strict ad visitors, funnel stages and load speed", () => {
    const r = (session_id: string, src: string | null, ua: string, extra: Partial<{ zip: string; event: string; step: string; detail: Record<string, unknown> }> = {}) =>
      ({ session_id, src, user_agent: ua, zip: extra.zip ?? null, event: extra.event ?? "page_view", step: extra.step ?? "zip", detail: extra.detail ?? {} });
    const lines = channelLines([
      r("a", "meta-x", FB), r("a", "meta-x", FB, { zip: "33156", step: "price" }), r("a", "meta-x", FB, { event: "first_screen", detail: { shell_ms: 300, mount_ms: 4000 } }),
      r("b", "meta-x", "Chrome"), r("c", "hanger-foot", "Safari", { zip: "33183", event: "booking_persisted" }),
    ], { mapMessages: 3, formLeads: 2 });
    expect(lines[0]).toBe("Ad clicks (in the app): 1 visitors → 1 ZIP → 1 price → 0 booked");
    expect(lines[1]).toBe("Door hangers: 1 visitors → 1 ZIP → 0 price → 1 booked");
    expect(lines[2]).toContain("1 ad-tagged visits from regular browsers");
    expect(lines).toContain("Instant-form leads (Meta): 2 · Calls/messages through MAP: 3");
    expect(lines.at(-1)).toContain("first screen 0.3s typical");
  });
});

import { baselineLines } from "../../supabase/functions/_shared/traffic-pace";
describe("clean baseline", () => {
  it("counts only in-app cold-ad visitors and shows progress to 150–200", () => {
    const FBUA = "Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/450.0]";
    const r = (id: string, src: string | null, ua: string, zip: string | null = null, step = "zip", event = "page_view") => ({ session_id: id, src, user_agent: ua, zip, step, event, detail: {} });
    const l = baselineLines([r("a", "meta-x", FBUA, "33156"), r("a", "meta-x", FBUA, "33156", "price"), r("b", "meta-x", FBUA), r("c", "meta-lead-es", FBUA, "33156"), r("d", "meta-x", "Chrome"), r("e", "hanger-foot", "Safari", "33183")], "2026-12-22T21:30:00Z");
    expect(l[0]).toContain("2 verified cold-ad visitors → 1 ZIP (50%) → 1 price (50%) → 0 booked (0%)");
    expect(l[1]).toBe("Sample: 2 of 150–200 needed for a first directional read. No conclusions yet.");
  });
});

import { measurementLines } from "../../supabase/functions/_shared/traffic-pace";
describe("measurement period report", () => {
  it("splits English and Spanish, excludes QA and non-app visits, and shows progress", () => {
    const FBUA = "Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/450.0]";
    const r = (id: string, src: string, lang: string, extra: Record<string, unknown> = {}) => ({ session_id: id, src, user_agent: FBUA, zip: null, step: "zip", event: "page_view", detail: {}, lang, ...extra });
    const rows = [
      r("a", "meta-es-blue-pricing", "es", { zip: "33156" }), r("a", "meta-es-blue-pricing", "es", { step: "reserve", zip: "33156" }), r("a", "meta-es-blue-pricing", "es", { event: "booking_persisted" }),
      r("a", "meta-es-blue-pricing", "es", { event: "first_screen", detail: { shell_ms: 500, mount_ms: 6000 } }),
      r("b", "meta-blue-pricing", "en"), r("q", "qa-check", "en"), r("f", "meta-lead-es", "es"),
    ];
    const start = "2026-12-23T00:00:00Z", now = Date.parse("2026-12-24T00:00:00Z");
    const l = measurementLines(rows, [{ lang: "es", src: "map", created_at: start }], [{ lang: "es", created_at: start }], { start }, now);
    expect(l[1]).toContain("$15.00 website ads");
    expect(l[2]).toContain("English: 1 verified cold-ad visitors");
    expect(l[5]).toContain("Spanish: 1 verified cold-ad visitors");
    expect(l[5]).toContain("first screen 0.5s typical");
    expect(l[6]).toBe("Spanish: ZIP 100% · service 100% · price 100% · booking form 1 reached, 100% completed · 1 booked");
    expect(l[7]).toBe("Spanish: instant-form leads 1 · bookings confirmed through MAP / form follow-up 1");
    expect(l[8]).toContain("Cost per booking (budget): website $15.00 · instant form $5.00");
    expect(l[9]).toContain("Sample: 2 of 150–200");
  });
});
