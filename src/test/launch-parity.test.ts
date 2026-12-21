import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { FOUNDING_CAP, CAR_OPENS_LINE, firstVisitOn, startsLine, fmtLaunchDate, type LaunchConfig } from "@/lib/launch";

describe("launch canon", () => {
  it("keeps the edge-function copy byte-identical", () => {
    expect(readFileSync("supabase/functions/_shared/launch.ts", "utf8")).toBe(readFileSync("src/lib/launch.ts", "utf8"));
  });
  const row = (first: string) => ({ first_visit_date: first }) as LaunchConfig["cleaning"];
  const cfg: LaunchConfig = { cleaning: row("2026-11-16"), lawn: row("2026-11-16"), car: row("2026-11-30"), global: { start_date_public: true } as LaunchConfig["global"] };
  it("formats launch_config dates", () => {
    expect(fmtLaunchDate("2026-11-16")).toBe("Monday, November 16");
    expect(fmtLaunchDate("2026-11-16", "en", "short")).toBe("Monday, Nov 16");
    expect(FOUNDING_CAP).toBe(25);
  });
  it("never shows a car care customer the cleaning/lawn date alone", () => {
    expect(startsLine(cfg, "en", ["detailing"])).toBe("Car care visits begin Monday, November 30");
    expect(startsLine(cfg, "en", ["lawn"])).toBe("First visits begin Monday, November 16");
    expect(startsLine(cfg, "en")).toContain("Car care visits begin Monday, November 30");
  });
  it("shows the opens-on-demand line while car care has no date", () => {
    const noCar: LaunchConfig = { ...cfg, car: { first_visit_date: null } as LaunchConfig["car"] };
    expect(startsLine(noCar, "en", ["detailing"])).toBe(CAR_OPENS_LINE.en);
    expect(startsLine(noCar, "es", ["detailing"])).toBe(CAR_OPENS_LINE.es);
    expect(startsLine(noCar, "en", ["cleaning", "detailing"])).toContain("Car care opens as soon as");
  });
  it("moves a Thanksgiving Thursday first visit to the next Thursday", () => {
    expect(firstVisitOn("2026-11-23", "Thursday", ["2026-11-26"])).toBe("2026-12-03");
    expect(firstVisitOn("2026-11-23", "Wednesday", ["2026-11-26"])).toBe("2026-11-25");
  });
  it("keeps launch dates out of the code", () => {
    const { execSync } = require("node:child_process");
    const hits = execSync(
      `grep -rniE "(nov(ember)?\\.? ?(2|5|9|16|17|30)\\b|\\b(2|5|9|16|17|23|26|30) (de )?nov(iembre)?|oct(ober)?\\.? ?(20|26|27)\\b|\\b(26|27) (de )?oct|2026-1[01]-[0-3][0-9])" src supabase/functions --include=*.ts --include=*.tsx -l | grep -vE "integrations/supabase/types.ts|src/test/|asset.json|socialPlanner.ts" || true`,
      { encoding: "utf8" },
    ).trim();
    // Approved document versions and dated, explicitly scoped hiring campaigns
    // are historical references, not operating launch dates. Keep the allowlist
    // narrow so actual launch literals in pages and senders still fail.
    const historical = new Set([
      'src/lib/memberGuide.ts',
      'supabase/functions/_shared/member-guide.ts',
      'supabase/functions/_shared/hire-ready-rules.ts',
      'supabase/functions/hiring-candidate/index.ts',
      // Document version stamps, audit notes and fixed test fixtures, not launch dates.
      'src/lib/car-care-ica.ts',
      'src/lib/consent.ts',
      'src/lib/livingDocs.ts',
      'supabase/functions/_shared/contract-template-seed.ts',
      'supabase/functions/_shared/cron-manifest.ts',
      'supabase/functions/jobber-sync/index.ts',
      'supabase/functions/pro-pay/index.ts',
      'supabase/functions/seed-tidy-docs/index.ts',
    ]);
    expect(hits.split('\n').filter(path => path && !historical.has(path))).toEqual([]);
  });
});
