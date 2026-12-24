import { describe, it, expect } from "vitest";
import { lintReply } from "../../supabase/functions/_shared/reply-lint";

const has = (r: string, last = "", what = "") => lintReply(r, "sms", last).some((i) => i.includes(what));

describe("reply-lint", () => {
  it("flags a plan price next to a frequency without /month (EN + ES)", () => {
    expect(has("El plan mensual es de $279 al mes (o $514 cada 2 semanas).", "", "without /month")).toBe(true);
    expect(has("$182 for a cut every 2 weeks", "", "without /month")).toBe(true);
  });
  it("passes correctly labelled prices", () => {
    expect(lintReply("el plan es de $279 al mes (o $514 al mes cada 2 semanas). — Tidy Customer Care", "sms")).toEqual([]);
    expect(lintReply("$514/month for a cleaning every 2 weeks. — Tidy Customer Care", "sms")).toEqual([]);
    expect(lintReply("Once a month: $189/month\nEvery 2 weeks: $348/month\nWeekly: $620/month — Tidy Customer Care", "sms")).toEqual([]);
  });
  it("blocks re-pitching prices after a price pushback with no question", () => {
    expect(has("Totally understand. Our once-a-month plan at $189/month is our lightest option.", "Never mind, that's too much money", "price objection")).toBe(true);
    expect(has("We completely understand, Darlene. Was the monthly cost higher than you expected?", "Never mind, that's too much money", "price objection")).toBe(false);
    expect(has("What are you comparing against? Once a month at $189 is our lowest option.", "Never mind, that's too much money", "price objection")).toBe(true);
  });
  it("blocks time promises, banned words and card requests", () => {
    expect(has("We'll come tomorrow!", "", "time promise")).toBe(true);
    expect(has("Our vetted staff", "", "vetted")).toBe(true);
    expect(has("Text us your card number", "", "card")).toBe(true);
    expect(has("Love your first visit or it's free.", "", "first")).toBe(false);
  });
});
