import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { AD_FIRST, AD_FROM, AD_PHONE, AD_CAP, AD_ZIPS, FOUNDING_STATE_KEY, adFirstHeadTags, adFirstHtml, adPricesLine, isAdVisitor } from "@/lib/adFirstScreen";
import { SIZE_PRICES } from "@/lib/pricing-canon";
import { PHONE_DISPLAY, PHONE_TEL } from "@/lib/landing";
import { customerCareLine } from "@/lib/brand";

const IG = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/21F90 Instagram 335.0.0";
const FB = "Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/470.0.0.40.103]";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1";

describe("ad visitors' first screen", () => {
  it("is shown for paid links and the Facebook/Instagram in-app browser only", () => {
    for (const src of ["meta-hoodie", "meta", "giveaway-ad", "giveaway-ad-2"]) expect(isAdVisitor(src, SAFARI)).toBe(true);
    for (const ua of [IG, FB]) for (const src of ["", null, "hanger-33156"]) expect(isAdVisitor(src, ua)).toBe(true);
    for (const src of ["", null, "hanger-33156", "giveaway-ig", "nd-daily", "ig-meta", "website"]) expect(isAdVisitor(src, SAFARI)).toBe(false);
  });
  it("carries the owner's wording in English and Spanish", () => {
    expect(AD_FIRST.headline).toEqual({ en: "Your home and lawn, handled.", es: "Tu casa y tu grama, atendidas." });
    expect(adPricesLine("en")).toBe("Cleaning from $139/mo · Lawn from $45/mo · Car care coming soon");
    expect(adPricesLine("es")).toBe("Limpieza desde $139/mes · Grama desde $45/mes · Cuidado de autos próximamente");
    expect(AD_FIRST.promise.en).toBe("No card to reserve. Founding spots are limited to 25 per neighborhood.");
    expect(AD_FIRST.promise.es).toBe("Sin tarjeta para reservar. Los lugares de fundador se limitan a 25 por vecindario.");
    for (const lang of ["en", "es"] as const) {
      const html = adFirstHtml(lang);
      for (const text of [AD_FIRST.headline[lang], AD_FIRST.promise[lang], AD_FIRST.other[lang], AD_FIRST.guarantee[lang], AD_FIRST.care[lang], `tel:${AD_PHONE.tel}`]) expect(html).toContain(text);
      for (const [zip, area] of AD_ZIPS) expect(html).toContain(`data-ad-zip="${zip}" aria-label="${zip} ${area}"`);
      expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(/\b(best|cheaper|new|launching|easy|fácil|nuevo|usted)\b|#1/i);
      expect(AD_FIRST.care[lang]).toBe(customerCareLine(lang));
    }
  });
  it("shows real prices, the real cap and the one customer number", () => {
    expect(AD_FROM.cleaning).toBe(SIZE_PRICES.cleaning[1]);
    expect(AD_FROM.lawn).toBe(SIZE_PRICES.lawn[1]);
    expect(AD_CAP).toBe(25);
    expect(AD_PHONE.display).toBe(PHONE_DISPLAY);
    expect(AD_PHONE.tel).toBe(PHONE_TEL);
  });
  it("is wired into the page shell and the saved-visit key matches the page", () => {
    const shell = readFileSync("index.html", "utf8");
    expect(shell).toContain("<!--tidy-ad-first-->");
    expect(readFileSync("vite.config.ts", "utf8")).toContain("replace('<!--tidy-ad-first-->', AD_FIRST_ENABLED ? adFirstHeadTags() : '')");
    expect(readFileSync("src/pages/Founding.tsx", "utf8")).toContain(`const KEY = "${FOUNDING_STATE_KEY}";`);
    const tags = adFirstHeadTags();
    expect(tags).toContain("window.__tidyAd=");
    expect(tags.match(/<script>/g)).toHaveLength(1);
    expect(tags.slice(tags.indexOf("<script>") + 8)).not.toMatch(/<(?!\/script>$)/);
    expect(readFileSync("drizzle/migrations/0402_founding_events_ad_first_screen_v2.sql", "utf8")).toContain("'ad_first_screen_v2'");
  });
});
