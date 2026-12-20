import { describe, it, expect } from "vitest";
import { CARD, visitWeeks, cardNumberLine, welcomeLine, stepTitle, savingChip, memberNumber } from "./membershipCard";

describe("membership card rules", () => {
  it("shows the founding deadline in English and Spanish", () => {
    expect(CARD.deadline).toEqual({
      en: "Founding pricing ends Jan 10.",
      es: "Las tarifas fundadoras terminan el 10 de enero.",
    });
  });
  it("shows 2, 4 and 8 visit dots over the next 8 weeks", () => {
    expect(visitWeeks("monthly")).toHaveLength(2);
    expect(visitWeeks("biweekly")).toHaveLength(4);
    expect(visitWeeks("weekly")).toHaveLength(8);
    expect(visitWeeks("biweekly")).toEqual([0, 2, 4, 6]);
  });
  it("keeps the founding number blank until the reservation returns one", () => {
    expect(cardNumberLine(null, 25, "33156", "en")).toBe("Nº __ of 25 · 33156");
    expect(cardNumberLine(7, 25, "33156", "en")).toBe("Nº 07 of 25 · 33156");
    expect(cardNumberLine(7, 25, "33156", "es")).toBe("Nº 07 de 25 · 33156");
    expect(memberNumber(12)).toBe("12");
  });
  it("writes the welcome line exactly as approved", () => {
    expect(welcomeLine("Ana", 7, 25, "en")).toBe("Welcome to Tidy, Ana. Founding Member Nº 07 of 25.");
    expect(welcomeLine("Ana", 7, 25, "es")).toBe("Bienvenido a Tidy, Ana. Miembro Fundador Nº 07 de 25.");
    expect(welcomeLine("Ana", null, 25, "en")).toBe("Welcome to Tidy, Ana.");
  });
  it("names each step and marks its key word", () => {
    expect(stepTitle("services", "en").join("")).toBe("What we'll handle");
    expect(stepTitle("sizes", "en").join("")).toBe("Your home, to scale");
    expect(stepTitle("sizes", "en", true).join("")).toBe("Your lawn, to scale");
    expect(stepTitle("sizes", "en", true, true).join("")).toBe("Your car");
    expect(stepTitle("price", "en").join("")).toBe("Your membership");
    expect(stepTitle("reserve", "en").join("")).toBe("Claim your spot");
    expect(stepTitle("reserve", "es")[1]).toBe("Asegura");
  });
  it("only shows a saving chip when there is a saving", () => {
    expect(savingChip(0, "en")).toBeNull();
    expect(savingChip(8, "en")).toBe("Save 8% a visit");
    expect(savingChip(18, "es")).toBe("Ahorra 18% por visita");
  });
});
