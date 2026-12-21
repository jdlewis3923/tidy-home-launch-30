import { describe, it, expect } from "vitest";
import { carVisitsLine, startsLine, type LaunchConfig } from "@/lib/launch";
import { foundingConfirmEmail, reservationConfirmSms } from "../../supabase/functions/_shared/reservation-emails";
const cfg = { global: { start_date_public: true }, cleaning: { first_visit_date: "2027-01-11" }, lawn: { first_visit_date: "2027-01-11" }, car: { first_visit_date: "2027-01-16" } } as LaunchConfig;
const lines = { en: "Car care visits begin Saturday, January 16.", es: "Las visitas de cuidado del carro empiezan el sábado 16 de enero." };
describe("owner-approved car start lines", () => {
  it.each(["en", "es"] as const)("shows the exact car date in %s choices and reservation messages", lang => {
    expect(carVisitsLine(cfg, lang)).toBe(lines[lang]);
    expect(startsLine(cfg, lang, ["detailing"], "long", true) + ".").toBe(lines[lang]);
    expect(reservationConfirmSms("Ana", cfg, ["cleaning", "detailing"], lang)).toContain(lines[lang]);
    const r = { first_name: "Ana", lang, founding: true, monthly_cents: 8900, custom_quote: false, preferred_day: "Saturday", preferred_time: "morning", zip: "33156", gift_addons: [], lines: [{ service: "detailing", size: 1, cadence: "monthly", monthly: 89 }] };
    expect(foundingConfirmEmail(r, cfg).html).toContain(lines[lang]);
  });
  it("keeps Monday January 11 for cleaning and lawn", () => {
    for (const service of ["cleaning", "lawn"]) {
      expect(startsLine(cfg, "en", [service], "long", true)).toBe("First visits begin Monday, January 11");
      expect(startsLine(cfg, "es", [service], "long", true)).toBe("Las primeras visitas empiezan el lunes 11 de enero");
    }
  });
  it("publishes only the car date with its own display switch", () => {
    const carOnly = { ...cfg, global: { start_date_public: false }, car: { first_visit_date: "2027-01-16", start_date_public: true } } as LaunchConfig;
    expect(carVisitsLine(carOnly)).toBe(lines.en);
    for (const lang of ["en", "es"] as const) expect(reservationConfirmSms("Ana", carOnly, ["detailing"], lang)).toContain(lines[lang]);
    expect(startsLine(carOnly, "es", ["cleaning", "detailing"])).toBe("Las primeras visitas empiezan el lunes 11 de enero. " + lines.es.slice(0, -1));
  });
  it("uses the launch row rather than freezing the car date", () => {
    expect(carVisitsLine({ ...cfg, car: { first_visit_date: "2027-01-23" } } as LaunchConfig)).toBe("Car care visits begin Saturday, January 23.");
    expect(carVisitsLine({ ...cfg, global: { start_date_public: false } } as LaunchConfig)).toBe("");
  });
});
