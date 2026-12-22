import { describe, it, expect } from "vitest";
import { carVisitsLine, startsLine, FIRST_VISITS_LINE, type LaunchConfig } from "@/lib/launch";
import { foundingConfirmEmail, reservationConfirmSms } from "../../supabase/functions/_shared/reservation-emails";
// Book now (owner, Dec 21 2026): the earliest visit dates stay in launch_config, but no customer line names them.
const cfg = { global: { start_date_public: true }, cleaning: { first_visit_date: "2027-01-11" }, lawn: { first_visit_date: "2027-01-11" }, car: { first_visit_date: "2027-01-16", start_date_public: true } } as LaunchConfig;
const DATE = /January|enero|Jan\.? \d|\b1[16]\b/i;
describe("no customer line names a start date", () => {
  it.each(["en", "es"] as const)("uses the approved now-booking line for every service mix in %s", lang => {
    for (const services of [["cleaning"], ["lawn"], ["detailing"], ["cleaning", "detailing"], undefined]) {
      expect(startsLine(cfg, lang, services, "long", true) + ".").toBe(FIRST_VISITS_LINE[lang]);
    }
    expect(carVisitsLine(cfg, lang)).toBe("");
  });
  it("words the line exactly as approved", () => {
    expect(FIRST_VISITS_LINE.en).toBe("Now booking. Tidy Customer Care confirms your first visit day.");
    expect(FIRST_VISITS_LINE.es).toBe("Ya estamos reservando. Tidy Customer Care confirma el día de tu primera visita.");
  });
  it.each(["en", "es"] as const)("keeps dates out of the %s booking text and email", lang => {
    expect(reservationConfirmSms("Ana", cfg, ["cleaning", "detailing"], lang)).not.toMatch(DATE);
    const r = { first_name: "Ana", lang, founding: true, monthly_cents: 8900, custom_quote: false, preferred_day: "Saturday", preferred_time: "morning", zip: "33156", gift_addons: [], lines: [{ service: "detailing", size: 1, cadence: "monthly", monthly: 89 }] };
    const mail = foundingConfirmEmail(r, cfg);
    expect(mail.html.replace(/<[^>]+>/g, " ")).not.toMatch(/January 1[16]|1[16] de enero/i);
    expect(mail.subject).toBe(lang === "es" ? "Ya estás reservado con Tidy." : "You're booked with Tidy.");
  });
  it("sends the approved booking text, signed once", () => {
    expect(reservationConfirmSms("Ana", cfg, ["lawn"], "en")).toBe("Hi Ana! You're booked with Tidy. We schedule first visits in the order members book, and Tidy Customer Care will text you to confirm your day before anything is charged. $0 today, no card. Questions: (786) 829-1141. Tidy Home Concierge Customer Service");
  });
});
