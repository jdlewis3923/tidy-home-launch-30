import { describe, it, expect } from "vitest";
import { buildDecisions, coverageChip, coverageLine, parseSales, topPriority } from "@/lib/adminCommand";

describe("Tidy Command helpers", () => {
  it("reads in-area leads and quote rate from the Sales Operations line", () => {
    expect(parseSales("8 in-area leads (30 d) · quote rate 63% · booked 1")).toEqual({ inArea: 8, quoteRate: 63 });
    expect(parseSales(undefined)).toEqual({ inArea: null, quoteRate: null });
  });
  it("marks a service with bookings and no ready Pro as URGENT, none booked as NOT READY", () => {
    expect(coverageChip({ service: "cleaning", status: "CRITICAL", ready_pros: 0, committed_members: 1 }).label).toBe("URGENT");
    expect(coverageChip({ service: "lawn", status: "NO_READY_CAPACITY", ready_pros: 0, committed_members: 0 }).label).toBe("NOT READY");
    expect(coverageChip({ service: "car", status: "GREEN", ready_pros: 1, committed_members: 0 }).label).toBe("READY");
    expect(coverageLine({ service: "cleaning", status: "CRITICAL", ready_pros: 0, committed_members: 1, unscheduled_members: 1 })).toBe("1 booking · unscheduled");
  });
  it("puts the booked service with no ready Pro at the top", () => {
    const p = topPriority([
      { service: "cleaning", status: "CRITICAL", ready_pros: 0, committed_members: 1 },
      { service: "lawn", status: "NO_READY_CAPACITY", ready_pros: 0, committed_members: 0 },
    ]);
    expect(p?.headline).toBe("Get cleaning");
    expect(p?.body).toBe("1 booked household needs confirmed coverage. No cleaning Pro is cleared yet.");
    expect(topPriority([{ service: "lawn", status: "GREEN", ready_pros: 1, committed_members: 2 }])).toBeNull();
  });
  it("collapses noisy alerts and keeps system items last", () => {
    const d = buildDecisions({
      alerts: [
        { id: "1", alert_type: "meta_lead", title: "New Meta lead: X · ZIP not supplied", created_at: "2026-12-27" },
        { id: "2", alert_type: "cron_stale", title: "Scheduled job not running: a", created_at: "2026-12-26" },
        { id: "3", alert_type: "cron_stale", title: "Scheduled job not running: b", created_at: "2026-12-26" },
        { id: "4", alert_type: "ops_digest", title: "9 AM ops digest", created_at: "2026-12-27" },
      ],
      paperwork: 4, webhookPct: 70.6,
    });
    expect(d.map((x) => x.key)).toEqual(["leads", "paperwork", "cron", "webhook"]);
    expect(d[0].detail).toBe("Meta inquiry · ZIP not supplied");
    expect(d[2].detail).toBe("2 jobs not running");
    expect(d[3].detail).toBe("70.6% shown · target 99%");
  });
});
