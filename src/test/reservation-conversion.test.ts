import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import * as copy from "@/lib/foundingReserve";
import { BAR_TRUST, HIGHEST_VALUE, PRICE_FAQ, RESERVE_CTA, ZERO_TODAY, afterHoursLine, careOpen, isMetaSrc, nextSteps, perVisitLine, scarcityLine } from "@/lib/foundingReserve";
import { splitFullName } from "@/lib/fullName";
import { missedCallReason } from "../../supabase/functions/_shared/twilio-voice.ts";

const read = (p: string) => readFileSync(p, "utf8");

describe("Reservation conversion (owner brief, Dec 9 2026)", () => {
  it("uses the approved primary button and $0 line in both languages", () => {
    expect(RESERVE_CTA).toEqual({ en: "Reserve free — $0 today", es: "Reserva gratis — $0 hoy" });
    expect(ZERO_TODAY.en).toBe("$0 today. Nothing is charged until you confirm, about a week before your first visit.");
    expect(ZERO_TODAY.es).toBe("$0 hoy. No se cobra nada hasta que confirmes, cerca de una semana antes de tu primera visita.");
    expect(BAR_TRUST.en).toBe("No card · Cancel anytime · 48-hr redo guarantee");
    const page = read("src/pages/Founding.tsx");
    expect(page).not.toContain("Continue to Date");
    expect(page).not.toContain("Best value");
    expect(HIGHEST_VALUE).toEqual({ en: "Highest value", es: "Mayor valor" });
  });

  it("words the per-visit line from the monthly charge and cadence", () => {
    expect(perVisitLine(348, "biweekly", "en")).toBe("About $161 per visit · about 2 visits a month");
    expect(perVisitLine(139, "monthly", "en")).toBe("$139 per visit · 1 visit a month");
    expect(perVisitLine(348, "biweekly", "es")).toBe("Aprox. $161 por visita · aprox. 2 visitas al mes");
  });

  it("shows the founding count only when it is real and open, and never '25 of 25 left'", () => {
    expect(scarcityLine(null, 25, "33156", "en")).toBeNull();
    expect(scarcityLine(0, 25, "33156", "en")).toBeNull();
    expect(scarcityLine(25, 25, "33156", "en")).toBe("Founding pricing is open · 25 homes per ZIP");
    expect(scarcityLine(12, 25, "33156", "en")).toBe("12 of 25 founding homes left in 33156");
    expect(scarcityLine(12, 25, "33156", "es")).toBe("Quedan 12 de 25 hogares fundadores en 33156");
  });

  it("splits one full-name field on the last space, the same way in the browser and on the server", () => {
    expect(splitFullName("  Ana  Maria Lopez ")).toEqual({ first: "Ana Maria", last: "Lopez" });
    expect(splitFullName("Ana")).toEqual({ first: "Ana", last: "" });
    const body = (p: string) => read(p).slice(read(p).indexOf("export function"));
    expect(body("supabase/functions/_shared/full-name.ts")).toBe(body("src/lib/fullName.ts"));
  });

  it("offers Call Monday to Saturday from 8 AM to 6 PM Eastern and the text button outside those hours", () => {
    expect(careOpen(new Date("2026-12-09T12:59:00Z"))).toBe(false); // Wed 7:59 AM ET
    expect(careOpen(new Date("2026-12-09T13:00:00Z"))).toBe(true); // Wed 8:00 AM ET
    expect(careOpen(new Date("2026-12-09T22:59:00Z"))).toBe(true); // Wed 5:59 PM ET
    expect(careOpen(new Date("2026-12-09T23:00:00Z"))).toBe(false); // Wed 6:00 PM ET
    expect(careOpen(new Date("2026-12-12T17:00:00Z"))).toBe(true); // Sat noon ET
    expect(careOpen(new Date("2026-12-13T17:00:00Z"))).toBe(false); // Sun noon ET
  });

  it("names the next open morning on the after-hours text button", () => {
    expect(afterHoursLine("en", new Date("2026-12-09T23:30:00Z"))).toBe("Text us — we reply tomorrow by 8 AM"); // Wed 6:30 PM ET
    expect(afterHoursLine("es", new Date("2026-12-09T23:30:00Z"))).toBe("Escríbenos — respondemos mañana antes de las 8 AM");
    expect(afterHoursLine("en", new Date("2026-12-12T23:30:00Z"))).toBe("Text us — we reply Monday by 8 AM"); // Sat 6:30 PM ET
    expect(afterHoursLine("en", new Date("2026-12-13T17:00:00Z"))).toBe("Text us — we reply Monday by 8 AM"); // Sun noon ET
    expect(afterHoursLine("es", new Date("2026-12-13T17:00:00Z"))).toBe("Escríbenos — respondemos el lunes antes de las 8 AM");
    expect(afterHoursLine("en", new Date("2026-12-12T03:30:00Z"))).toBe("Text us — we reply tomorrow by 8 AM"); // Fri 10:30 PM ET, Saturday is open
    expect(afterHoursLine("en", new Date("2026-12-09T11:00:00Z"))).toBe("Text us — we reply by 8 AM"); // Wed 6 AM ET, same morning
  });

  it("counts a call as missed when nobody answered or it lasted under 10 seconds", () => {
    for (const status of ["no-answer", "busy", "failed"]) expect(missedCallReason(status, undefined)).toBe(status);
    expect(missedCallReason("completed", "4")).toBe("under_10_seconds");
    expect(missedCallReason("completed", "10")).toBeNull();
    expect(missedCallReason("completed", "45")).toBeNull();
    expect(missedCallReason("completed", undefined)).toBeNull();
  });

  it("queues the missed-call text once per number per day, in plain GSM characters, and follow-ups at +1h and +24h", () => {
    const sql = read("drizzle/migrations/0385_reservation_conversion.sql");
    const text = sql.match(/'(Tidy: Sorry we missed your call\.[^']+)'/)?.[1] ?? "";
    expect(text).toContain("jointidy.co/founding?src=missed-call");
    expect(text).toContain("Reply STOP to opt out");
    expect(/^[\x20-\x7E]+$/.test(text)).toBe(true);
    expect(sql).toContain("template_name = 'missed_call_textback' AND created_at > now() - interval '24 hours'");
    expect(sql).toContain("public.is_candidate_phone(e164)");
    expect(sql).toContain("FOREACH k IN ARRAY ARRAY['1h','24h']");
    expect(sql).toContain("l.sms_consent AND l.phone IS NOT NULL");
  });

  it("keeps the reserve summary to three lines and the price FAQ to three questions", () => {
    expect(nextSteps("en")).toHaveLength(3);
    expect(nextSteps("es")).toHaveLength(3);
    expect(PRICE_FAQ.map(f => f.q.en)).toEqual(["When am I charged?", "Can I cancel?", "Who comes into my home?"]);
  });

  it("makes no comparative or backup-Pro claims and speaks Spanish with tú", () => {
    const all = JSON.stringify([...Object.values(copy).filter(v => typeof v !== "function"), nextSteps("en"), nextSteps("es")]);
    expect(all).not.toMatch(/\bbest\b|cheaper|#1|save vs|backup|\busted\b|\bsu precio\b/i);
    expect(all).not.toContain("(305) 240-4465");
  });

  it("treats only paid-social tags as Meta traffic", () => {
    expect(isMetaSrc("meta")).toBe(true);
    expect(isMetaSrc("meta-dec")).toBe(true);
    expect(isMetaSrc("hanger-33156")).toBe(false);
    expect(isMetaSrc("")).toBe(false);
  });

  it("shows the real spots left and the rate lock under the price, and nothing invented", () => {
    expect(copy.spotsLeftLine(21, "33156", "en")).toBe("Only 21 founding spots left in 33156");
    expect(copy.spotsLeftLine(21, "33183", "es")).toBe("Quedan solo 21 lugares de fundador en 33183");
    expect(copy.spotsLeftLine(1, "33186", "en")).toBe("Only 1 founding spot left in 33186");
    expect(copy.spotsLeftLine(null, "33156", "en")).toBeNull();
    expect(copy.spotsLeftLine(0, "33156", "en")).toBeNull();
    expect(copy.spotsLeftLine(5, "", "en")).toBeNull();
    expect(copy.RATE_LOCK).toEqual({ en: "Your founding rate never goes up. No card to reserve.", es: "Tu tarifa de fundador nunca sube. No necesitas tarjeta para reservar." });
  });

  it("treats every giveaway source as a giveaway visit and nothing else", () => {
    for (const src of ["giveaway", "giveaway-ig", "giveaway-fb", "giveaway-fbgroup", "giveaway-nd", "giveaway-gbp", "giveaway-ad"]) expect(copy.isGiveawaySrc(src)).toBe(true);
    for (const src of ["", null, "meta", "doorhanger_en", "ig-giveaway"]) expect(copy.isGiveawaySrc(src)).toBe(false);
    expect(copy.GIVEAWAY.entered).toEqual({ en: "You're entered. Winner drawn January 5.", es: "Ya estás participando. El ganador se anuncia el 5 de enero." });
    expect(copy.GIVEAWAY.rulesHref).toBe("/giveaway/index.html");
  });

  it("ad visitors get the ZIP-first screen and the giveaway entry until the draw closes", async () => {
    const copy = await import("@/lib/foundingReserve");
    const during = Date.parse("2026-12-11T15:00:00Z"), after = Date.parse("2027-01-05T05:00:00Z");
    for (const src of ["giveaway-ad", "giveaway-ad-2", "meta", "meta-dec"]) { expect(copy.adZipFirst(src, during)).toBe(true); expect(copy.entersGiveaway(src, during)).toBe(true); expect(copy.adZipFirst(src, after)).toBe(false); }
    for (const src of ["", null, "giveaway-ig", "hanger-33156", "nd-daily", "ig-meta"]) expect(copy.adZipFirst(src, during)).toBe(false);
    expect(copy.entersGiveaway("giveaway-ig", after)).toBe(true);
    expect(copy.AD_ZIP.headline.en).toBe("Enter your ZIP to claim your free entry — up to $189 off your first month.");
    expect(copy.AD_ZIP.headline.es).toBe("Ingresa tu código postal para participar gratis — hasta $189 de descuento en tu primer mes.");
    expect(copy.AD_ZIP.trust.en).toBe("No card to reserve · Pinecrest, Kendall, Kendall West.");
  });
});
