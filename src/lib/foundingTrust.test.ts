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
