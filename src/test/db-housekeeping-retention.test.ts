import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const sql = readFileSync("drizzle/migrations/0415_housekeeping_retention_dec21.sql", "utf8").replace(/\s+/g, " ");

describe("nightly housekeeping retention (owner, Dec 21 2026)", () => {
  it.each([
    ["public.kpi_snapshots", "computed_at", "7 days"],
    ["public.cron_runs", "scheduled_at", "3 days"],
    ["public.cron_acks", "at", "3 days"],
    ["public.cron_completions", "started_at", "3 days"],
    ["public.ops_agent_runs", "started_at", "7 days"],
    ["public.integration_logs", "created_at", "14 days"],
    ["public.jobber_webhook_log", "created_at", "14 days"],
    ["public.admin_alerts", "resolved_at", "14 days"],
    ["public.kpi_alerts", "resolved_at", "14 days"],
    ["public.ops_agent_exceptions", "resolved_at", "14 days"],
    ["net._http_response", "created", "1 day"],
    ["auth.refresh_tokens", "updated_at", "7 days"],
  ])("expires %s using %s after %s", (table, column, retention) => {
    expect(sql).toContain(`DELETE FROM ${table}`);
    expect(sql).toContain(`${column} < now() - interval '${retention}'`);
  });

  it("keeps failed and unprocessed integration and Jobber webhook evidence", () => {
    expect(sql).toContain("AND status IN ('success', 'warning') AND error_message IS NULL");
    expect(sql).toContain("AND processed_at IS NOT NULL AND error_message IS NULL");
  });

  it("expires only resolved alerts and exceptions, and preserves runs that still have exceptions", () => {
    for (const table of ["admin_alerts", "kpi_alerts", "ops_agent_exceptions"]) {
      expect(sql).toContain(`SELECT id FROM public.${table} WHERE resolved_at IS NOT NULL AND resolved_at < now() - interval '14 days'`);
    }
    expect(sql).toContain("AND NOT EXISTS ( SELECT 1 FROM public.ops_agent_exceptions e WHERE e.run_id = r.id)");
    expect(sql.indexOf("DELETE FROM public.ops_agent_exceptions")).toBeLessThan(sql.indexOf("DELETE FROM public.ops_agent_runs"));
  });

  it("expires only revoked refresh tokens and never touches business or message records", () => {
    expect(sql).toContain("WHERE revoked IS TRUE AND updated_at < now() - interval '7 days'");
    expect(sql).not.toMatch(/DELETE FROM (public\.)?(founding_events|customers|reservations|payments|pro_|sms_|email_)/i);
    expect(sql).toContain("REVOKE ALL ON FUNCTION public.db_housekeeping_nightly() FROM PUBLIC, anon, authenticated");
  });
});
