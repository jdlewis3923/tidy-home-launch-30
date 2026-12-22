import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// P1 (Dec 22): /founding paints its first screen from index.html for every visitor, and the page
// renders without waiting on the site-live and visibility reads.
describe("founding first screen without the splash", () => {
  const html = readFileSync("index.html", "utf8");
  it("paints the hero top for all visitors, ad links included, and hides the loader", () => {
    expect(html).toContain("d.id='tidy-ad-first';d.className='fs0'");
    expect(html).toContain("html.tidy-no-splash .tidy-route-loader{display:none}");
    expect(html).not.toMatch(/location\.pathname==='\/founding'\)&&!\(window\.__tidyFounding/);
    expect(html).toContain("sk.href='/founding-sky.webp'");
  });
  it("uses the same sky file the hero uses", () => {
    expect(readFileSync("src/components/founding/FoundingHeroV3.tsx", "utf8")).toContain('const skyImg = "/founding-sky.webp";');
  });
  it("lets /founding render while the gate reads are loading", () => {
    expect(readFileSync("src/App.tsx", "utf8")).toContain("if (onFounding && previewChecked && (isLoading || vis.isLoading)) return <>{children}</>;");
  });
  it("tracks from navigation start", () => {
    const t = readFileSync("src/lib/foundingTracker.ts", "utf8");
    for (const e of ["first_screen", "alive", "web_vitals", "booking_persisted"]) expect(t + readFileSync("src/pages/Founding.tsx", "utf8")).toContain(`"${e}"`);
  });
});

describe("price-forward test switch", () => {
  it("index.html and the page use the same on/off switch", async () => {
    const { FOUNDING_DEFAULT_ARM } = await import("@/lib/foundingVariant");
    expect(readFileSync("index.html", "utf8")).toContain(`ARM='${FOUNDING_DEFAULT_ARM}'`);
  });
});
