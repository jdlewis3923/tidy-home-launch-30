import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { APPR_V2, SENIOR_V2_SWITCH, appreciationOff } from "@/lib/appreciation";
import * as server from "../../supabase/functions/_shared/appreciation.ts";

const BANNED = /\b(new|launching|best|easy|#1|cheaper|vetted|employee|staff|laundry|maid|reserve|reservation)\b/i;
const all = (o: unknown): string[] => typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(all) : [];
const fakeDb = (status: string | null) => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: status ? { status } : null }) }) }) }),
});

describe("Senior 55+ eligibility control (owner spec Dec 27 2026)", () => {
  it("uses the spec's exact senior wording, bilingual, with no banned words", () => {
    expect(APPR_V2.confirmSenior.en).toBe("I confirm that I am 55 or older and eligible for the senior benefit.");
    expect(APPR_V2.confirmSenior.es).toBe("Confirmo que tengo 55 años o más y que cumplo los requisitos del beneficio para mayores.");
    expect(APPR_V2.helper.en).toBe("Confirm once. Normally, no documents are needed.");
    expect(APPR_V2.ask.es).toBe("¿Descuento para mayores o militares?");
    for (const t of all(APPR_V2)) expect(t).not.toMatch(BANNED);
    expect(SENIOR_V2_SWITCH).toBe("appreciation_senior_v2");
  });

  it("an open review keeps the price; not eligible / removed end it going forward", async () => {
    for (const s of ["attested", "verified", "review_required"]) expect(await server.appreciationEligible(fakeDb(s), "u")).toBe(true);
    for (const s of ["not_eligible", "revoked"]) expect(await server.appreciationEligible(fakeDb(s), "u")).toBe(false);
  });

  it("spec price cases hold: one 10% (never 20%), $139 → $125.10, $182 → $163.80, $45 → $40.50", () => {
    expect(139 - appreciationOff(139)).toBeCloseTo(125.1, 2);
    expect(182 - appreciationOff(182)).toBeCloseTo(163.8, 2);
    expect(45 - appreciationOff(45)).toBeCloseTo(40.5, 2);
    expect(server.appreciationCents(13900)).toBe(1390);
  });

  it("the database never stores a birthdate, ID or document", () => {
    const sql = readFileSync("docs/db-changes/appreciation_senior_review_2026-12-27.sql", "utf8").toLowerCase();
    expect(sql).not.toMatch(/\b(dob|birth_?date|date_of_birth|id_number|license|ssn|id_image|document_url)\b\s+(text|date|bytea|timestamptz)/);
    expect(sql).toContain("threshold_met boolean");
  });

  it("the senior confirmation is a deliberate, unchecked action that resets when the category changes", () => {
    const tsx = readFileSync("src/components/appreciation/Appreciation.tsx", "utf8");
    expect(tsx).toMatch(/useState\(false\)/);
    expect(tsx.match(/setPick\(k\); setOk\(false\);/g)?.length).toBe(2);
  });
});

describe("Appreciation final safeguards (Dec 27 2026)", () => {
  it("billing actions: review keeps, notice waits, due ends, restore re-applies, ended stays ended", () => {
    const now = new Date("2027-01-10T12:00:00Z");
    expect(server.appreciationBillingAction({ status: "review_required" }, now)).toBe("keep");
    expect(server.appreciationBillingAction({ status: "not_eligible", end_due_at: "2027-01-15T00:00:00Z" }, now)).toBe("wait");
    expect(server.appreciationBillingAction({ status: "not_eligible", end_due_at: "2027-01-09T00:00:00Z" }, now)).toBe("end");
    expect(server.appreciationBillingAction({ status: "revoked", end_due_at: "2027-01-09T00:00:00Z", stripe_removed_at: "2027-01-09T01:00:00Z" }, now)).toBe("keep");
    expect(server.appreciationBillingAction({ status: "attested", stripe_removed_at: "2027-01-09T01:00:00Z" }, now)).toBe("restore");
    expect(server.appreciationBillingAction({ status: "verified" }, now)).toBe("keep");
  });
  it("family members confirm for the 55+ member, EN/ES, no banned words", () => {
    expect(APPR_V2.confirmFamily.en).toContain("I manage this membership for them");
    expect(APPR_V2.family.es).toContain("familiar de 55 años o más");
    for (const t of [APPR_V2.family, APPR_V2.confirmFamily].flatMap(all)) expect(t).not.toMatch(BANNED);
  });
  it("reviews need an objective reason code; restores are audited; notice is 7 days", () => {
    const sql = readFileSync("docs/db-changes/appreciation_safeguards_2026-12-27.sql", "utf8");
    expect(sql).toContain("objective_reason_required");
    expect(sql).toMatch(/'member_correction','conflicting_info','duplicate_claim','relationship_change','owner_audit'/);
    expect(sql).toContain("'restore'");
    expect(sql).toContain("interval '7 days'");
  });
});
