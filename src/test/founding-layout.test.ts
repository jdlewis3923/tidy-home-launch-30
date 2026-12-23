import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { highestValueKey } from "@/lib/foundingReserve";

const read = (p: string) => readFileSync(p, "utf8");
const files = (dir: string): string[] => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : /\.(tsx?|css)$/.test(n) && !/\.test\./.test(n) ? [p] : []; });

describe("/founding layout pass (owner, Dec 9 2026)", () => {
  it("badges only the single highest-value add-on; a tie gets none", () => {
    expect(highestValueKey([{ key: "cabinets", price: 50 }, { key: "grout", price: 45 }, { key: "oven", price: 45 }])).toBe("cabinets");
    expect(highestValueKey([{ key: "a", price: 50 }, { key: "b", price: 50 }, { key: "c", price: 35 }])).toBeNull();
    expect(highestValueKey([])).toBeNull();
  });

  it("shows the membership card only from the Price step on, as the statement", () => {
    const page = read("src/pages/Founding.tsx");
    expect(page).toContain('const summaryStep = s.step === "price" || s.step === "reserve";');
    expect(page).toContain('{!v5 && summaryStep && <aside className="tm-rail"');
    expect(page).toContain('{!v5 && s.step === "reserve" && <MembershipCardBar d={cardData} />}');
    expect(page).not.toContain("storyStep");
  });

  it("does not repeat a price on the service rows of the Price step", () => {
    const page = read("src/pages/Founding.tsx");
    expect(page).not.toContain("founding-price-line-");
    expect(page).not.toContain("founding-quote-from-");
  });

  it('never says "best" or "mejor" (superlative) in customer copy — owner rule', () => {
    const skip = /src\/(pages\/Admin|components\/admin|integrations|test)\//;
    const hits = files("src").filter(p => !skip.test(p) && /\.tsx?$/.test(p)).filter(p => {
      const text = read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      const strings = text.match(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|>[^<>{}\n]+</g) ?? [];
      return strings.some(v => /\b(best|best-value)\b(?![- ]effort)|\bel mejor\b|\bla mejor\b|\blos mejores\b|\bmejor (valor|precio|estimad|estimaci|estado)/i.test(v) && !/founding-best-value/.test(v));
    });
    expect(hits).toEqual([]);
  });

  it("makes no popularity claim anywhere on the site", () => {
    const hits = files("src").filter(p => /most popular|más popular|mas popular/i.test(read(p).replace(/\/\*[\s\S]*?\*\//g, "")));
    expect(hits).toEqual([]);
  });

  it("shows HOME CONCIERGE alone beside the circle logo in the funnel header", () => {
    expect(read("src/components/FoundingCompactHeader.tsx")).toContain("<Wordmark tagOnly />");
  });
});
