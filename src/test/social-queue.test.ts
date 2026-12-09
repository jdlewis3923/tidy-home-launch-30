import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { QUEUE_ALERT_BELOW, QUEUE_REFILL_BELOW, QUEUE_TARGET_DAYS, coveredDays, queueHealth } from "@/lib/socialQueue";

describe("social queue (owner rule: every channel posts at least once a day)", () => {
  it("tops up below 14 queued days and alerts below 7", () => {
    expect(queueHealth(14)).toBe("ok");
    expect(queueHealth(13)).toBe("low");
    expect(queueHealth(7)).toBe("low");
    expect(queueHealth(6)).toBe("critical");
    expect(queueHealth(0)).toBe("critical");
  });
  it("counts the reserve behind the queue", () => expect(coveredDays({ days_ahead: 12, reserve: 30 })).toBe(42));
  it("uses the same thresholds and posting times as the database top-up", () => {
    const sql = readFileSync("drizzle/migrations/0390_social_queue_refill.sql", "utf8");
    expect(sql).toContain(`IF ahead < ${QUEUE_REFILL_BELOW} THEN`);
    expect(sql).toContain(`IF ahead < ${QUEUE_ALERT_BELOW} THEN`);
    expect(sql).toContain(`today + ${QUEUE_TARGET_DAYS}`);
    expect(sql).toContain("' 08:45'");
    expect(sql).toContain("' 12:30'");
    expect(sql).toMatch(/s\.is_spare AND NOT s\.is_test/);
    expect(sql).toMatch(/NOT EXISTS \(SELECT 1 FROM social_publish_ledger l WHERE l\.post_id=s\.id\)/);
  });
});
