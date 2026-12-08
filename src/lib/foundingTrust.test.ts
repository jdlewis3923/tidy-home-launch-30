import { describe, expect, it } from "vitest";
import { heroSubline, HERO_SUBLINE, HANGER_SUBLINE, fromPriceDetail, fromPrice, reviewExcerpts, AFTER_RESERVE } from "./foundingTrust";
import type { GoogleReview } from "./googleReviews";

const review = (over: Partial<GoogleReview>): GoogleReview => ({ id: null, author: "Maria Garcia", author_photo: null, rating: 5, relative_time: null, publish_time: null, text: "The house looked great when I got home.", review_uri: null, neighborhood: null, service: "cleaning", ...over });

describe("/founding trust copy", () => {
  it("mirrors the hanger promise only when src starts with hanger", () => {
    expect(heroSubline("hanger-33186-a", "en")).toBe(HANGER_SUBLINE.en);
    expect(heroSubline("Hanger", "es")).toBe(HANGER_SUBLINE.es);
    expect(heroSubline("", "en")).toBe(HERO_SUBLINE.en);
    expect(heroSubline("map", "es")).toBe(HERO_SUBLINE.es);
  });
  it("does not promise three services in the hero", () => {
    expect(`${HERO_SUBLINE.en} ${HERO_SUBLINE.es}`).not.toMatch(/three|tres|car care|\bautos?\b/i);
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
    expect(AFTER_RESERVE.steps).toHaveLength(4);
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
    expect(CONCIERGE.lead.en).toBe("Questions? Tidy Customer Care:");
    expect(CONCIERGE.tail).toEqual({ en: "call or text", es: "llama o escribe" });
    expect(JSON.stringify(CONCIERGE)).not.toMatch(/7 d/);
  });
});

describe("page-specific steps", () => {
  it("lawn pages confirm the lawn size, with the same four steps otherwise", () => {
    expect(stepsFor("lawn")[1].h.en).toBe("We confirm your lawn size");
    expect(stepsFor("cleaning")[1].h.en).toBe("We confirm your home size");
    expect(stepsFor("lawn")).toHaveLength(4);
  });
});

import { UPGRADE, upgradeRows } from "@/lib/foundingTrust";
describe("upgrade comparison (owner rows, Dec 8)", () => {
  it("lists the eight rows in the owner's order with the owner's wording", () => {
    expect(upgradeRows(true).map(r => r.key)).toEqual(["price", "guarantee", "proof", "protection", "door", "coverage", "paying", "bundle"]);
    expect(UPGRADE.heading.en).toBe("Already have help? Meet the Tidy difference.");
    expect(UPGRADE.heading.es).toBe("¿Ya tienes ayuda? Conoce la diferencia Tidy.");
    expect(UPGRADE.headingParts.en.join("")).toBe(UPGRADE.heading.en);
    expect(UPGRADE.headingParts.es.join("")).toBe(UPGRADE.heading.es);
    expect(UPGRADE.rows.map(r => [r.label.en, r.typical.en, r.tidy.en])).toEqual([
      ["Price", "Goes up when they decide", "Founding price locked for life"],
      ["If it's not right", "You ask, and hope", "Written 48-hour Service Guarantee: we come back free"],
      ["Proof", "You check the work yourself", "Photo-verified Visit Report after every visit"],
      ["Protection", "Often uninsured; the liability can fall on you", "Background-checked Pros with $1M liability coverage"],
      ["At your door", "Street clothes", "Tidy vest and photo ID badge"],
      ["Coverage", "Sick day means no visit", "Tidy Customer Care handles the reschedule. You never chase anyone."],
      ["Paying", "Cash, Zelle and reminders", "One membership, one monthly bill"],
      ["Bundle", "No reward", "A free premium add-on every month when you bundle cleaning + lawn"],
    ]);
    expect(UPGRADE.care.en).toBe("Tidy Customer Care · (786) 829-1141 · call or text");
  });
  it("drops the locked founding price when founding homes are full", () => {
    expect(upgradeRows(false).map(r => r.key)).toEqual(["guarantee", "proof", "protection", "door", "coverage", "paying", "bundle"]);
  });
  it("never promises a backup Pro, never claims to be cheaper, and uses tú in Spanish", () => {
    const all = JSON.stringify(trustCopy);
    expect(all).not.toMatch(/backup|respaldo|same week|misma semana/i);
    expect(all).not.toMatch(/cheaper|más barato|save \$|ahorra/i);
    const rows = UPGRADE.rows.flatMap(r => [r.typical.es, r.tidy.es]).join(" ");
    expect(rows).not.toMatch(/\busted\b|\bsu hogar\b/i);
  });
});
