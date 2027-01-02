import { describe, expect, it } from "vitest";
import { heroSubline, HERO_SUBLINE, HANGER_SUBLINE, fromPriceDetail, fromPrice, reviewExcerpts, AFTER_RESERVE } from "./foundingTrust";
import type { GoogleReview } from "./googleReviews";

const review = (over: Partial<GoogleReview>): GoogleReview => ({ id: null, author: "Maria Garcia", author_photo: null, rating: 5, relative_time: null, publish_time: null, text: "The house looked great when I got home.", review_uri: null, neighborhood: null, service: "cleaning", ...over });

import { visitsHeadline } from "./foundingTrust";
describe("card visits headline", () => {
  it("is singular and exact for one visit, rounded with About otherwise", () => {
    expect(visitsHeadline(1, "en")).toBe("1 visit a month");
    expect(visitsHeadline(1, "es")).toBe("1 visita al mes");
    expect(visitsHeadline(4, "en")).toBe("4 visits a month");
    expect(visitsHeadline(26 / 12, "en")).toBe("About 2 visits a month");
    expect(visitsHeadline(26 / 12, "es")).toBe("Aprox. 2 visitas al mes");
  });
});

describe("/founding trust copy", () => {
  it("mirrors the hanger promise only when src starts with hanger", () => {
    expect(heroSubline("hanger-33186-a", "en")).toBe(HANGER_SUBLINE.en);
    expect(heroSubline("Hanger", "es")).toBe(HANGER_SUBLINE.es);
    expect(heroSubline("", "en")).toBe(HERO_SUBLINE.en);
    expect(heroSubline("map", "es")).toBe(HERO_SUBLINE.es);
  });
  it("names all three live services in the hero (car care bookable since Dec 18 2026)", () => {
    expect(HERO_SUBLINE.en).toMatch(/your car/i);
    expect(HERO_SUBLINE.es).toMatch(/carro/i);
  });
  it("says what the from price buys, from the pricing data", () => {
    expect(fromPrice("cleaning")).toBe(139);
    expect(fromPrice("lawn")).toBe(45);
    expect(fromPriceDetail("cleaning", "en")).toBe("1 full home clean every month");
    expect(fromPriceDetail("lawn", "en")).toBe("1 mow every month");
    expect(fromPriceDetail("lawn", "es")).toBe("1 corte de grama cada mes");
  });
  it("never claims payment waits until after the first visit", () => {
    const all = AFTER_RESERVE.steps.map(s => `${s.d.en} ${s.d.es}`).join(" ");
    expect(all).not.toMatch(/pay nothing until|no paga nada hasta/i);
    expect(AFTER_RESERVE.steps).toHaveLength(3);
  });
  it("shows only whole, real five-star reviews with first name and last initial", () => {
    const long = "x".repeat(200);
    const out = reviewExcerpts([
      review({ id: "a", text: "First clean was great.  Booked the next one." }),
      review({ id: "b", author: "Carlos Rodriguez", text: "Everything went smoothly and the house looked great." }),
      review({ id: "c", text: long }),
      review({ id: "d", text: "Cut off review text that ends with…" }),
      review({ id: "e", rating: 4 }),
      review({ id: "f", service: "car_care" }),
      review({ id: "g", author: "MarzzPro" }),
    ]);
    expect(out.map(r => r.id)).toEqual(["a", "b"]);
    expect(out[0]).toEqual({ id: "a", text: "First clean was great. Booked the next one.", name: "Maria G." });
    expect(out[1].name).toBe("Carlos R.");
  });
  it("shows no quotes when fewer than two qualify", () => {
    expect(reviewExcerpts([review({ id: "a" })])).toEqual([]);
    expect(reviewExcerpts([])).toEqual([]);
  });
});

import { CONCIERGE, afterReserveSteps as stepsFor } from "@/lib/foundingTrust";
import * as trustCopy from "@/lib/foundingTrust";

describe("corporate concierge line (Dec 8 correction)", () => {
  it("carries no owner name, photo, initials or personal story anywhere in the trust copy", () => {
    const all = JSON.stringify(trustCopy);
    expect(all).not.toMatch(/Justin|Lewis|\bJL\b|Founder, Tidy|Fundador de Tidy|I built|creé Tidy/);
    expect("FOUNDER" in trustCopy).toBe(false);
  });
  it("uses the owner's wording and does not claim seven-day answering", () => {
    expect(CONCIERGE.lead.en).toBe("Tidy Customer Care");
    expect(CONCIERGE.tail).toEqual({ en: "call or text", es: "llama o escribe" });
    expect(JSON.stringify(CONCIERGE)).not.toMatch(/7 d/);
  });
});

describe("page-specific steps", () => {
  it("every page shows the same three reassuring steps, with no size check", () => {
    expect(stepsFor("lawn")).toEqual(stepsFor("cleaning"));
    expect(stepsFor("lawn")).toHaveLength(3);
    expect(JSON.stringify(stepsFor("lawn"))).not.toMatch(/size/i);
  });
});

import { UPGRADE, upgradeRows } from "@/lib/foundingTrust";
describe("upgrade comparison (owner rows, Dec 8)", () => {
  it("lists the eight rows in the owner's order with the owner's wording", () => {
    expect(upgradeRows(true).map(r => r.key)).toEqual(["provider", "guarantee", "care", "accountability", "billing", "bundle", "price", "flexibility"]);
    expect([UPGRADE.typical.en, UPGRADE.tidy.en, UPGRADE.typical.es, UPGRADE.tidy.es]).toEqual(["Separate providers", "Tidy membership", "Proveedores separados", "Membresía Tidy"]);
    expect(UPGRADE.heading.en).toBe("Already have help? See the Tidy difference.");
    expect(UPGRADE.heading.es).toBe("¿Ya tienes ayuda? Mira la diferencia Tidy.");
    expect(UPGRADE.headingParts.en.join("")).toBe(UPGRADE.heading.en);
    expect(UPGRADE.headingParts.es.join("")).toBe(UPGRADE.heading.es);
    expect(UPGRADE.rows.map(r => [r.label.en, r.typical.en, r.tidy.en])).toEqual([
      ["One provider", "A different company or person for each service", "House, lawn and car: one company, one membership"],
      ["Service Guarantee", "No written guarantee", "48-Hour Service Guarantee: if it's not right, we return and make it right at no charge"],
      ["Customer Care", "One person's cell phone", "Tidy Customer Care: (786) 829-1141, call or text, Mon–Sat 8–6"],
      ["Accountability", "Quality depends on who shows up", "The Tidy team, trained and uniformed, with Tidy accountable for every visit"],
      ["Billing", "Separate payments to each provider", "One monthly bill, managed in one place"],
      ["Bundle value", "Nothing extra for combining services", "A premium add-on every month at no charge when you bundle"],
      ["Price protection", "Rates change without notice", "Founding rate locked for the life of your membership"],
      ["Flexibility", "Informal, case by case", "Month to month: skip, pause or cancel anytime"],
    ]);
    expect(UPGRADE.care.en).toBe("Tidy Customer Care · (786) 829-1141 · call or text");
  });
  it("drops the locked founding price when founding homes are full", () => {
    expect(upgradeRows(false).map(r => r.key)).toEqual(["provider", "guarantee", "care", "accountability", "billing", "bundle", "flexibility"]);
  });
  it("never promises a backup Pro, never claims to be cheaper, and uses tú in Spanish", () => {
    const all = JSON.stringify(trustCopy);
    expect(all).not.toMatch(/backup|respaldo|same week|misma semana/i);
    expect(all).not.toMatch(/cheaper|más barato|save \$|ahorra/i);
    const rows = UPGRADE.rows.flatMap(r => [r.typical.es, r.tidy.es]).join(" ");
    expect(rows).not.toMatch(/\busted\b|\bsu hogar\b/i);
    expect(JSON.stringify(UPGRADE)).not.toMatch(/street clothes|zelle|and hope|uninsured|ropa de calle|sin seguro/i);
  });
});

import { servicePriceLines, foundingCounter, showsRemaining, bundleNudge, STEP_BAR, SERVICE_CARD } from "@/lib/foundingTrust";
describe("step 2 service cards (Dec 8 conversion pass)", () => {
  it("leads with the every-2-weeks price from the pricing canon", () => {
    expect(servicePriceLines("cleaning", "en")).toEqual({ from: "From $139/mo", detail: "Every 2 weeks: about $118 a visit" });
    expect(servicePriceLines("lawn", "en")).toEqual({ from: "From $45/mo", detail: "Every 2 weeks: $82/mo, about $38 a visit" });
    expect(servicePriceLines("lawn", "es").detail).toBe("Cada 2 semanas: $82/mes, aprox. $38 por visita");
  });
  it("shows the remaining count only once 10 homes are reserved in the ZIP", () => {
    expect(foundingCounter(25, 25, "en")).toBe("Founding pricing is open · 25 homes per ZIP");
    expect(foundingCounter(16, 25, "en")).toBe("Founding pricing is open · 25 homes per ZIP");
    expect(foundingCounter(25, 25, "en", true)).toBe("Founding pricing ends Jan 10 · 25 homes per ZIP");
    expect(foundingCounter(25, 25, "es", true)).toBe("Las tarifas fundadoras terminan el 10 de enero · 25 hogares por código postal");
    expect(foundingCounter(15, 25, "en")).toBe("15 of 25 founding homes left");
    expect(showsRemaining(16, 25)).toBe(false);
    expect(showsRemaining(15, 25)).toBe(true);
    expect(foundingCounter(0, 25, "en")).toBe("Founding homes are fully reserved");
  });
  it("names the other service once exactly one is chosen, and unlocks at two", () => {
    expect(bundleNudge([], "en")).toMatchObject({ state: "offer", text: "Add a 2nd service → free premium add-on every month" });
    expect(bundleNudge(["cleaning"], "en")).toMatchObject({ state: "add", add: "lawn", cta: "Add it", text: "Add Lawn Care and get a free add-on every month" });
    expect(bundleNudge(["lawn"], "en")).toMatchObject({ state: "add", add: "cleaning", text: "Add House Cleaning and get a free add-on every month" });
    expect(bundleNudge(["cleaning", "lawn"], "en")).toMatchObject({ state: "unlocked", text: "Bundle unlocked: free premium add-on every month" });
  });
  it("words the phone bar and cards as the owner supplied", () => {
    expect(`${STEP_BAR.count(1, "en")} · ${STEP_BAR.next.en}`).toBe("1 service selected · Next: your price");
    expect(STEP_BAR.count(2, "en")).toBe("2 services selected");
    expect(STEP_BAR.hint.en).toBe("Choose at least one service");
    expect(SERVICE_CARD.trust.en).toBe("Your regular Pro · 48-hr Service Guarantee · Cancel anytime");
    expect(SERVICE_CARD.bullets.lawn.map(b => b.en)).toEqual(["Mowed, edged and line-trimmed", "Every hard surface blown clean", "Priced by your grass, not your lot"]);
  });
});

import { UPGRADE_CLOSE } from "@/lib/foundingTrust";
describe("/founding comparison close", () => {
  it("never claims cheaper, a backup Pro, or uses usted", () => {
    const all = JSON.stringify(UPGRADE_CLOSE).toLowerCase();
    for (const banned of ["cheaper", "más barato", "backup", "respaldo", "usted"]) expect(all).not.toContain(banned);
  });
});

import { foundingCtaHref, pageSrc } from "@/lib/landing";
describe("marketing page buttons hand off to /founding with a page tag", () => {
  it("tags each page", () => {
    expect(foundingCtaHref("/")).toBe("/founding?src=home");
    expect(foundingCtaHref("/house-cleaning")).toBe("/founding?src=cleaning-page");
    expect(foundingCtaHref("/lawn-care/")).toBe("/founding?src=lawn-page");
    expect(foundingCtaHref("/bundle")).toBe("/founding?src=bundle-page");
  });
  it("keeps campaign params and replaces an incoming src", () => {
    expect(foundingCtaHref("/", "?src=doorhanger_en&utm_source=google&lang=es")).toBe("/founding?src=home&utm_source=google&lang=es");
  });
  it("tags Car Care, which books on /founding", () => {
    expect(pageSrc("/car-detailing")).toBe("car-page");
  });
});

import { cadenceSavingPct, frequencyLabel, stepBaths, bathsLabel, typicalBaths, aboutVisits, STEPS_COPY } from "@/lib/foundingTrust";
import { CLEANING_BANDS } from "@/lib/pricing-canon";
describe("/founding steps 3–5 (Dec 8 friction pass)", () => {
  it("shows the real cadence saving on the frequency buttons", () => {
    expect(frequencyLabel("cleaning", null, "monthly", "en")).toBe("Once a month");
    expect(frequencyLabel("cleaning", 1, "biweekly", "en")).toBe("Every 2 weeks · save 15% a visit");
    expect(frequencyLabel("cleaning", 1, "weekly", "en")).toBe("Weekly · save 24% a visit");
    expect(frequencyLabel("cleaning", 3, "weekly", "es")).toBe("Cada semana · ahorra 24% por visita");
    expect(cadenceSavingPct("lawn", 2, "biweekly")).toBe(15);
    expect(cadenceSavingPct("lawn", 2, "weekly")).toBe(25);
  });
  it("steps bathrooms by 0.5 between 1 and 7+", () => {
    expect(stepBaths("2", 1)).toBe("2.5");
    expect(stepBaths("2", -1)).toBe("1.5");
    expect(stepBaths("1", -1)).toBe("1");
    expect(stepBaths("7", 1)).toBe("7");
    expect(bathsLabel("7")).toBe("7+");
    expect(bathsLabel("2.5")).toBe("2.5");
  });
  it("defaults bathrooms to a typical count that never moves the size up", () => {
    for (const band of CLEANING_BANDS) expect(Number(typicalBaths(band.size))).toBeLessThanOrEqual(band.baths);
    expect(typicalBaths(2)).toBe("2");
  });
  it("rounds visits a month with 'about'", () => {
    expect(aboutVisits(4.33, "en")).toBe("About 4");
    expect(aboutVisits(2.17, "es")).toBe("Aprox. 2");
  });
  it("uses the owner's single agreement and time label", () => {
    expect(STEPS_COPY.scopeAgree.en).toBe("I've reviewed what's included for my services, and I understand my Pros use my home's water and electricity during visits.");
    expect(STEPS_COPY.time.en).toBe("Preferred time (optional)");
    expect(STEPS_COPY.scopeAgree.es).not.toMatch(/\busted\b/i);
  });
});
