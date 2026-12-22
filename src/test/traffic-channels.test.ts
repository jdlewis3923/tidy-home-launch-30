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
