import { describe, it, expect } from "vitest";
import { asksForVisit, bundleOfferEnabled, promoAllowed, addonTextAllowed, pickAddon } from "../../supabase/functions/_shared/growth-rules";

const now = new Date("2026-12-10T15:00:00Z");
const ago = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const base = { serviceCount: 1, latestRating: null as number | null, openRedo: false, bundleOffer: true };

describe("growth triggers", () => {
  it("referral after visits 1 and 2 only, not with an open redo", () => {
    expect(asksForVisit(1, base)).toEqual(["referral"]);
    expect(asksForVisit(2, base)).toContain("referral");
    expect(asksForVisit(3, base)).not.toContain("referral");
    expect(asksForVisit(1, { ...base, openRedo: true })).not.toContain("referral");
  });
  it("review + Nextdoor ask only after visit 2", () => {
    expect(asksForVisit(2, base)).toContain("review");
    // Already tapped Google from the rating thank-you page: no second review request.
    expect(asksForVisit(2, { ...base, tappedGoogle: true })).not.toContain("review");
    expect(asksForVisit(2, { ...base, tappedGoogle: true })).toContain("referral");
    expect(asksForVisit(1, base)).not.toContain("review");
    expect(asksForVisit(5, base)).not.toContain("review");
  });
  it("bundle offer at visit 4 is off unless the setting is literally true", () => {
    expect(asksForVisit(4, { ...base, bundleOffer: undefined })).toEqual([]);
    expect([null, {}, { bundle_offer_enabled: false }, { bundle_offer_enabled: "true" }, { bundle_offer_enabled: true }].map(bundleOfferEnabled)).toEqual([false, false, false, false, true]);
  });
  it("bundle offer at visit 4 with rating 4–5 or none, never 3-service members", () => {
    expect(asksForVisit(4, base)).toEqual(["bundle"]);
    expect(asksForVisit(4, { ...base, latestRating: 5 })).toEqual(["bundle"]);
    expect(asksForVisit(4, { ...base, latestRating: 3 })).toEqual([]);
    expect(asksForVisit(4, { ...base, serviceCount: 3 })).toEqual([]);
    expect(asksForVisit(3, base)).toEqual([]);
  });
});

describe("promo governor", () => {
  it("max 2 promo texts per 30 days", () => {
    expect(promoAllowed({ now, channel: "sms", sentAt: [ago(1)] }).ok).toBe(true);
    expect(promoAllowed({ now, channel: "sms", sentAt: [ago(1), ago(20)] }).ok).toBe(false);
    expect(promoAllowed({ now, channel: "sms", sentAt: [ago(1), ago(31)] }).ok).toBe(true);
  });
  it("max 4 promo emails per 30 days", () => {
    expect(promoAllowed({ now, channel: "email", sentAt: [ago(1), ago(2), ago(3)] }).ok).toBe(true);
    expect(promoAllowed({ now, channel: "email", sentAt: [ago(1), ago(2), ago(3), ago(4)] }).ok).toBe(false);
  });
  it("suppressed after a redo, low rating or failed payment", () => {
    expect(promoAllowed({ now, channel: "sms", sentAt: [], lastRedoAt: ago(5) })).toEqual({ ok: false, reason: "recent_redo" });
    expect(promoAllowed({ now, channel: "sms", sentAt: [], lastLowRatingAt: ago(5) })).toEqual({ ok: false, reason: "low_rating" });
    expect(promoAllowed({ now, channel: "email", sentAt: [], paymentFailing: true })).toEqual({ ok: false, reason: "payment_failed" });
    expect(promoAllowed({ now, channel: "sms", sentAt: [], lastRedoAt: ago(40) }).ok).toBe(true);
  });
});

describe("pre-visit add-on", () => {
  it("max once per member per month", () => {
    expect(addonTextAllowed(null, now)).toBe(true);
    expect(addonTextAllowed("2026-12-02T15:00:00Z", now)).toBe(false);
    expect(addonTextAllowed("2026-11-28T15:00:00Z", now)).toBe(true);
  });
  it("only active add-ons for that service", () => {
    const cat = [
      { addon_key: "a", services: ["lawn"], is_active: false },
      { addon_key: "b", services: ["cleaning"], is_active: true },
      { addon_key: "c", services: ["lawn"], is_active: true },
    ];
    expect(pickAddon(cat, "lawn", now)?.addon_key).toBe("c");
    expect(pickAddon(cat, "detailing", now)).toBeNull();
  });
});
