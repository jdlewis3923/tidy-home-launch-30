import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { MEMBER_CONTENT } from "../../tailwind.member.config";
import base from "../../tailwind.config";

// Every member-only file must be excluded from the public sheet, or it is shipped twice;
// every excluded member file must be in the member sheet, or its styles vanish.
describe("member utility sheet split", () => {
  const excluded = (base.content as string[]).filter((g) => g.startsWith("!")).map((g) => g.slice(1));
  it("member files are excluded from the public sheet", () => {
    for (const f of MEMBER_CONTENT) expect(excluded).toContain(f);
  });
  it("member pages import the member sheet", () => {
    for (const n of ["DashboardIndex", "DashboardPlan", "Billing", "Account"]) {
      expect(readFileSync(`src/pages/${n}.tsx`, "utf8")).toContain("@/styles/member-utilities.css");
    }
  });
  it("public pages never import member-only components", () => {
    for (const p of ["Index", "Founding"]) {
      const src = readFileSync(`src/pages/${p}.tsx`, "utf8");
      for (const f of MEMBER_CONTENT.filter((x) => x.includes("components/dashboard"))) {
        const name = f.split("/").pop()!.replace(/\.tsx?$/, "");
        expect(src).not.toMatch(new RegExp(`components/dashboard/(steps/)?${name}["']`));
      }
    }
  });
});
