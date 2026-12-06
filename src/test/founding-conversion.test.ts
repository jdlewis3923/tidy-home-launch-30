import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { canShowPriceTextPrompt, isBotUserAgent } from "@/lib/foundingConversion";

describe("Founding conversion safeguards", () => {
  it.each([
    "facebookexternalhit/1.1",
    "meta-externalagent/1.1",
    "Facebot",
    "Googlebot/2.1",
    "AdsBot-Google",
    "bingbot/2.0",
    "Mozilla/5.0 HeadlessChrome/131.0.0.0",
  ])("flags the crawler user agent: %s", (ua) => {
    expect(isBotUserAgent(ua)).toBe(true);
  });

  it("does not flag an ordinary phone browser", () => {
    expect(isBotUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toBe(false);
  });

  it("allows the exit prompt only after a price, once, and before reservation", () => {
    expect(canShowPriceTextPrompt(false, false, false)).toBe(false);
    expect(canShowPriceTextPrompt(true, false, false)).toBe(true);
    expect(canShowPriceTextPrompt(true, true, false)).toBe(false);
    expect(canShowPriceTextPrompt(true, false, true)).toBe(false);
  });

  it("uses the exact 15-second, three-session passive burst rule and real-visitor defaults", () => {
    const sql = readFileSync("drizzle/migrations/0365_founding_conversion_bot_filtering.sql", "utf8");
    expect(sql).toContain("interval '15 seconds'");
    expect(sql).toContain("bool_and(e.event IN ('page_view','price_fetch','page_leave'))");
    expect(sql).toContain("NOT bool_or(e.event = 'click')");
    expect(sql).toContain(") >= 3");
    expect(sql).toContain("coalesce(_until, now()), false)");
    expect(sql).toContain("coalesce(_now, now()), false)");
  });
});
