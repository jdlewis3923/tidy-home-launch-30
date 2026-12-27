/** Admin — Tidy Appreciation eligibility (owner spec Dec 27 2026). Shows claims and open reviews; every decision is audited server-side.
 *  No evidence, birthdates or IDs are ever entered here: only the threshold result, method and a short reason. */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

type Claim = {
  user_id: string; email: string | null; category: string; status: string; attested_at: string; claim_channel: string | null;
  review_reason: string | null; review_method: string | null; reviewed_at: string | null; starts: string | null; stripe_applied_at: string | null;
  end_due_at: string | null; stripe_removed_at: string | null;
};
const CAT: Record<string, string> = { senior_55: "Senior 55+", veteran: "Veteran", active_duty: "Active duty" };
const STATUS: Record<string, string> = { attested: "Self-attested", review_required: "Review open", verified: "Verified", not_eligible: "Not eligible", revoked: "Removed" };
// Objective reasons only — never appearance, names, accents or demographics (owner rule).
const REASONS = [["member_correction", "Member corrected their claim"], ["conflicting_info", "Member gave conflicting information"], ["duplicate_claim", "Possible duplicate / transferred benefit"], ["relationship_change", "Account or household relationship changed"], ["owner_audit", "Owner-approved audit found a specific inconsistency"]] as const;
const METHODS = [["video_review", "Private video review"], ["owner_review", "Owner review"], ["member_correction", "Member corrected it"], ["other", "Other"]] as const;
const db = supabase as unknown as { rpc: (fn: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> };

export default function AppreciationReview() {
  const [rows, setRows] = useState<Claim[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    db.rpc("admin_appreciation_list").then(({ data, error }) => { setErr(error?.message ?? null); setRows((data as Claim[]) ?? []); });
  }, []);
  useEffect(load, [load]);

  const act = async (c: Claim, status: string) => {
    let reason: string | null = null; let method: string | null = null;
    if (status === "review_required") {
      const pick = window.prompt(`Objective reason (never appearance). Type a number:\n${REASONS.map(([, l], i) => `${i + 1}. ${l}`).join("\n")}`);
      const r = REASONS[Number(pick) - 1]; if (!r) return;
      const note = window.prompt("Short factual note (optional; no ID numbers, no birthdates):")?.trim();
      reason = note ? `${r[0]}: ${note}` : r[0];
    }
    if (status === "attested" && (c.status === "not_eligible" || c.status === "revoked")) {
      reason = window.prompt("Why is this benefit being restored? (e.g. marked in error after review)")?.trim() || null;
      if (!reason) return;
    }
    if (status === "verified" || status === "not_eligible") {
      const pick = window.prompt(`How was it resolved? Type a number:\n${METHODS.map(([, l], i) => `${i + 1}. ${l}`).join("\n")}`);
      const m = METHODS[Number(pick) - 1]; if (!m) return; method = m[0];
      reason = window.prompt("Short note (no ID numbers, no birthdates):")?.trim() || null;
    }
    setBusy(c.user_id);
    const { error } = await db.rpc("admin_set_appreciation", { _user: c.user_id, _status: status, _reason: reason, _method: method });
    setBusy(null);
    if (error) setErr(error.message); else load();
  };

  const open = rows.filter((r) => r.status === "review_required").length;
  return (
    <section className="rounded-2xl border border-border bg-card p-4" data-testid="admin-appreciation">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-black text-foreground">Tidy Appreciation</h2>
        <p className="text-sm text-muted-foreground">{rows.length} claims · {open} open reviews · {rows.filter((r) => r.stripe_applied_at).length} applied</p>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">A pending review never changes a price. "Not eligible" emails the member and ends the 10% after 7 days, from the next invoice only; past savings are never charged back. "Restore" puts it back and is logged.</p>
      {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1">Member</th><th>Benefit</th><th>Status</th><th>Claimed</th><th>Billing</th><th>Review</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.user_id} className="border-t border-border align-top">
                <td className="py-2">{r.email ?? r.user_id.slice(0, 8)}</td>
                <td>{CAT[r.category] ?? r.category}</td>
                <td className={r.status === "review_required" ? "font-semibold text-amber-600" : ""}>{STATUS[r.status] ?? r.status}</td>
                <td>{r.attested_at.slice(0, 10)}{r.claim_channel ? ` · ${r.claim_channel}` : ""}</td>
                <td>{r.stripe_removed_at ? `Ended ${r.stripe_removed_at.slice(0, 10)}` : r.end_due_at ? `Ends ${r.end_due_at.slice(0, 10)} (notice sent)` : r.stripe_applied_at ? "Applied" : r.starts === "month_2" ? "Starts month 2" : "Not applied"}</td>
                <td className="max-w-[220px] text-xs text-muted-foreground">{[r.review_reason, r.review_method, r.reviewed_at?.slice(0, 10)].filter(Boolean).join(" · ") || "—"}</td>
                <td className="whitespace-nowrap space-x-1">
                  {r.status === "attested" && <Button size="sm" variant="outline" disabled={busy === r.user_id} onClick={() => act(r, "review_required")}>Open review</Button>}
                  {r.status === "review_required" && <>
                    <Button size="sm" variant="outline" disabled={busy === r.user_id} onClick={() => act(r, "verified")}>Verified</Button>
                    <Button size="sm" variant="outline" disabled={busy === r.user_id} onClick={() => act(r, "not_eligible")}>Not eligible</Button>
                    <Button size="sm" variant="ghost" disabled={busy === r.user_id} onClick={() => act(r, "attested")}>Close, no change</Button>
                  </>}
                  {(r.status === "not_eligible" || r.status === "revoked") && <Button size="sm" variant="outline" disabled={busy === r.user_id} onClick={() => act(r, "attested")}>Restore</Button>}
                </td>
              </tr>
            ))}
            {!rows.length && !err && <tr><td colSpan={7} className="py-3 text-muted-foreground">No claims yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
