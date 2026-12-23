import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { DEFAULT_CADENCE, DEFAULT_SIZE, FLOW, QUOTE_FROM_SIZE, bathNote, canSkipSizes, pricesAt, repeatedTapDetector, reselectCounter, typicalLine } from "@/lib/foundingFlow";
import { CLEANING_MONTHLY, BILLED_MONTHLY } from "@/lib/pricing-canon";
import { funnelCell } from "@/components/admin/FunnelBySourceCard";

const read = (p: string) => readFileSync(p, "utf8");

describe("/founding Services → Size → Price (owner brief, Dec 9 2026)", () => {
  it("pre-fills the smallest sizes so the first price matches the ads, once a month", () => {
    expect(DEFAULT_SIZE).toEqual({ cleaning: 1, lawn: 1 });
    expect(DEFAULT_CADENCE).toBe("monthly");
    expect(read("src/pages/Founding.tsx")).toContain("cadence: { cleaning: DEFAULT_CADENCE, lawn: DEFAULT_CADENCE }");
    // The price a first-time visitor sees for one service comes from the catalog, unchanged.
    expect(CLEANING_MONTHLY[DEFAULT_SIZE.cleaning][DEFAULT_CADENCE]).toBe(139);
    expect(BILLED_MONTHLY.lawn[DEFAULT_SIZE.lawn][DEFAULT_CADENCE]).toBe(45);
  });

  it("skips the size step only for one service with complete choices", () => {
    expect(canSkipSizes(1, true)).toBe(true);
    expect(canSkipSizes(1, false)).toBe(false);
    expect(canSkipSizes(2, true)).toBe(false);
    expect(canSkipSizes(0, true)).toBe(false);
  });

  it("uses the approved wording in both languages", () => {
    expect(FLOW.seePrice).toEqual({ en: "See my price", es: "Ver mi precio" });
    expect(FLOW.hint.en).toBe("Tap a service above");
    expect(FLOW.added.en).toBe("Added");
    expect(FLOW.addressTitle.en).toBe("Use my address to size my home");
    expect(FLOW.orPick.en).toBe("Or pick the closest");
    expect(FLOW.confirm.en).toBe("We confirm your size from county records before anything is charged.");
    for (const copy of Object.values(FLOW)) if ("es" in copy) expect(copy.es.trim().length).toBeGreaterThan(0);
    expect(pricesAt("biweekly", "en")).toBe("Monthly price · every 2 weeks");
    expect(pricesAt("biweekly", "es")).toBe("Precio mensual · cada 2 semanas");
  });

  it("says plainly when bathrooms move the size, with no price before the Price step", () => {
    expect(bathNote(2, "2", "en")).toBe("Up to 2.5 bathrooms fit Size 2.");
    expect(bathNote(2, "3.5", "en")).toBe("With 3.5 baths we'll price this as Size 3.");
    expect(bathNote(2, "3", "es")).toBe("Con 3 baños lo cotizamos como Tamaño 3.");
    expect(bathNote(5, "7", "en")).toBe("With 7 baths, a free walkthrough confirms your exact price.");
    expect(bathNote(null, "2", "en")).toBe("");
    for (const lang of ["en", "es"] as const) expect(bathNote(2, "3.5", lang)).not.toContain("$");
  });

  it("shows each size's usual bedrooms and bathrooms", () => {
    expect(typicalLine(1, "en")).toBe("Usually 1–2 bed · 1–2 bath");
    expect(typicalLine(2, "en")).toBe("Usually 3 bed · 2–2.5 bath");
    expect(typicalLine(3, "en")).toBe("Usually 4 bed · 3–3.5 bath");
    expect(typicalLine(2, "es")).toBe("Generalmente 3 hab. · 2–2.5 baños");
    expect(typicalLine(4, "en")).toBe("Usually 4–5 bath");
  });

  it("tapping a size always means that size, and bathrooms never block the button", () => {
    const page = read("src/pages/Founding.tsx"), editor = read("src/components/FoundingSizeEditor.tsx");
    expect(page).toContain("cleaningRange: size, bathsSet: false, ...(typeof size === 'number' ? { baths: typicalBaths(size) } : {})");
    expect(page).toContain("effectiveCleaning={cleanSize}");
    expect(FLOW.moreBaths).toEqual({ en: "More bathrooms than usual?", es: "¿Más baños de lo normal?" });
    expect(editor).not.toMatch(/aria-disabled|fz-included|VisitCalendar|priceFor/);
    expect(read("src/components/founding/FunnelParts.tsx") + read("src/lib/membershipCard.ts")).not.toMatch(/Most popular|Más popular|vc-ribbon/);
  });

  it("prices large homes and lawns From the largest listed size, and counts a second size change once", () => {
    expect(QUOTE_FROM_SIZE).toEqual({ cleaning: 5, lawn: 3 });
    expect(CLEANING_MONTHLY[QUOTE_FROM_SIZE.cleaning].monthly).toBe(595);
    expect(BILLED_MONTHLY.lawn[QUOTE_FROM_SIZE.lawn].monthly).toBe(99);
    expect(FLOW.walkthrough.en).toBe("Free walkthrough to confirm your exact price");
    const again = reselectCounter();
    expect(again("cleaning")).toBe(false); expect(again("cleaning")).toBe(true); expect(again("cleaning")).toBe(false); expect(again("lawn")).toBe(false);
  });

  it("records the four Size-step signals and the database accepts each one", () => {
    const { readdirSync } = require("node:fs") as typeof import("node:fs");
    const sql = read(`drizzle/migrations/${readdirSync("drizzle/migrations").find(f => f.includes("founding_size_signals"))}`);
    const code = read("src/pages/Founding.tsx") + read("src/lib/foundingTracker.ts"), card = read("src/components/admin/FunnelBySourceCard.tsx");
    for (const event of ["size_reselect", "bath_bump", "sizes_exit", "quote_path_shown"]) {
      expect(sql).toContain(`'${event}'`); expect(code).toContain(`"${event}"`); expect(card).toContain(`"${event}"`);
    }
  });

  it("reports a repeated tap once at the third tap on the same target within 5 seconds", () => {
    const tap = repeatedTapDetector();
    expect(tap("services|Lawn Care", 0)).toBeNull();
    expect(tap("services|Lawn Care", 1000)).toBeNull();
    expect(tap("services|Lawn Care", 2000)).toBe(3);
    expect(tap("services|Lawn Care", 2500)).toBeNull();
    const slow = repeatedTapDetector();
    expect(slow("a", 0)).toBeNull(); expect(slow("a", 3000)).toBeNull(); expect(slow("a", 6000)).toBeNull();
    const mixed = repeatedTapDetector();
    expect(mixed("a", 0)).toBeNull(); expect(mixed("b", 100)).toBeNull(); expect(mixed("a", 200)).toBeNull(); expect(mixed("a", 300)).toBeNull();
  });

  it("records the five new signals and the database accepts each one", () => {
    const sql = read(readdirMigration());
    const page = read("src/pages/Founding.tsx") + read("src/lib/foundingTracker.ts");
    for (const event of ["services_dwell_ms", "sizes_dwell_ms", "repeated_tap", "defaults_accepted", "autosize_used"]) {
      expect(sql).toContain(`'${event}'`);
      expect(page).toMatch(new RegExp(event.replace("services_dwell_ms", "_dwell_ms").replace("sizes_dwell_ms", "_dwell_ms")));
    }
  });

  it("shows no price before the Price step (owner decision, Dec 9 2026)", () => {
    const page = read("src/pages/Founding.tsx");
    // The classic flow (?flow=classic) keeps this rule; the v5 flow (owner, Dec 23 2026) shows "from" prices on its cards by design.
    const services = page.slice(page.indexOf('{!v5 && s.step === "services" && ('), page.indexOf('{s.step === "price" && ('));
    expect(services).not.toMatch(/money\(|servicePriceLines|priceFor=|planTotal=|total=/);
    expect(services).toContain("FLOW.cardLine[svc][lang]");
    expect(FLOW.cardLine.cleaning).toEqual({ en: "Every room, top to bottom", es: "Cada habitación, de arriba abajo" });
    expect(FLOW.cardLine.lawn.en).toBe("Mow, edge, trim, blow");
    for (const line of [...Object.values(FLOW.cardLine.cleaning), ...Object.values(FLOW.cardLine.lawn)]) expect(line).not.toMatch(/[$\d]/);
    expect(page).toContain("const priceRevealed = !!s.priceSeen");
  });

  it("keeps Car Care a slim line and the service card one button", () => {
    const page = read("src/pages/Founding.tsx");
    expect(page).not.toContain("founding-service-soon");
    expect(page).toContain('className={`fs-card');
    expect(funnelCell(null, true)).toBe("–");
    expect(funnelCell(82, true)).toBe("82s");
    expect(funnelCell(undefined)).toBe("0");
  });
});

function readdirMigration() {
  const { readdirSync } = require("node:fs") as typeof import("node:fs");
  const file = readdirSync("drizzle/migrations").filter(f => f.endsWith(".sql")).sort().reverse().find(f => read(`drizzle/migrations/${f}`).includes("defaults_accepted"));
  return `drizzle/migrations/${file}`;
}
