import "@/styles/area-utilities.css";
/**
 * /admin/lawn-verification — measure every lawn reservation's turf from aerial
 * imagery before it can convert. Turf only: never house, driveway, walkways,
 * patio, pool or decking. The band is derived in the database.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { lawnBandFromSqFt, LAWN_SIZE_NAMES, type CanonSize } from "@/lib/pricing-canon";

type Row = {
  id: string; created_at: string; first_name: string; last_name: string; email: string; street: string; city: string; zip: string;
  status: string; founding: boolean | null; founding_number: number | null; lawn_selected_size: string | null;
  lawn_measured_sqft: number | null; lawn_verified_size: string | null; lawn_verified_at: string | null;
  lawn_size_confirmation: string | null; is_test_row: boolean;
};

const sizeName = (s: string | null) => (s === "custom" ? "Custom quote" : s ? LAWN_SIZE_NAMES[Number(s) as CanonSize] : "—");

type Change = {
  id: string; created_at: string; subscription_id: string; user_id: string; kind: string; source: string; cadence: string;
  selected_size: string; measured_sqft: number | null; verified_size: string | null; status: string; apply_error: string | null;
  old_monthly_cents: number | null; new_monthly_cents: number | null;
};
type LawnSub = { id: string; user_id: string; plan_lines: unknown; lawn_measured_sqft: number | null };
const money = (c: number | null) => (c == null ? "—" : `$${Math.round(c / 100)}`);

/** Paid members: lawn added from an account, and size corrections after a Pro reports an oversized yard. */
function PaidMemberLawn() {
  const [changes, setChanges] = useState<Change[]>([]);
  const [subs, setSubs] = useState<LawnSub[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [{ data: c }, { data: s }] = await Promise.all([
      supabase.from("lawn_plan_changes").select("*").order("created_at", { ascending: true }).limit(100),
      supabase.from("subscriptions").select("id, user_id, plan_lines, lawn_measured_sqft").contains("services", ["lawn"]).in("status", ["active", "paused"]),
    ]);
    const list = (c ?? []) as Change[]; const ss = (s ?? []) as LawnSub[];
    setChanges(list); setSubs(ss);
    const ids = [...new Set([...list.map((x) => x.user_id), ...ss.map((x) => x.user_id)])];
    if (ids.length) {
      const { data: p } = await supabase.from("profiles").select("id, first_name, last_name, address_line1, zip").in("id", ids);
      setNames(Object.fromEntries((p ?? []).map((r) => [r.id, `${r.first_name ?? ""} ${r.last_name ?? ""} · ${r.address_line1 ?? ""} ${r.zip ?? ""}`.trim()])));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(key: string, body: Record<string, unknown>) {
    setBusy(key);
    const { data, error } = await supabase.functions.invoke("lawn-plan-change", { body });
    setBusy(null);
    if (error || !data?.ok) { toast.error(`Not saved: ${data?.error ?? error?.message ?? "error"}`); return; }
    const k = data.result.kind as string;
    toast.success(k === "size_up" ? "Size up — waiting on the customer to confirm" : k === "size_down" ? "Moved down and applied" : k === "quote" ? "Over 12,000 sq ft — quote by hand" : data.applied ? "Applied" : "No change needed");
    setDraft({}); void load();
  }
  const open = changes.filter((c) => ["pending_verification", "failed"].includes(c.status));
  const lawnSize = (pl: unknown) => {
    const l = (Array.isArray(pl) ? pl : []).find((x: { service?: string }) => x.service === "lawn") as { size_tier?: number; cadence?: string } | undefined;
    return l ? `${sizeName(String(l.size_tier))} · ${l.cadence}` : "—";
  };
  return (
    <div className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-4">
      <div>
        <h2 className="text-lg font-black">Paid members</h2>
        <p className="text-sm text-muted-foreground">Lawn added from an account waits here — no bill and no lawn visit until measured. Size-ups wait for the customer; size-downs apply straight away. The new price is swapped on their bill by lookup key.</p>
        <p className="mt-1 text-sm font-semibold" data-testid="lawn-plan-open-count">{open.length} waiting to be measured</p>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Paid lawn measurement queue">
      <table className="w-full text-sm" data-testid="lawn-plan-queue">
        <thead className="text-xs text-muted-foreground"><tr>{["Requested", "Member", "Kind", "Selected", "Status", "Measured turf sq ft", ""].map((h) => <th key={h} className="px-2 py-1 text-left font-medium">{h}</th>)}</tr></thead>
        <tbody>
          {open.map((c) => {
            const n = Number(draft[c.id]); const d = n > 0 ? lawnBandFromSqFt(n) : null; const differs = d !== null && d !== c.selected_size;
            return (
              <tr key={c.id} className={`border-t border-border ${differs ? "bg-gold/15" : ""}`}>
                <td className="px-2 py-2 text-xs">{new Date(c.created_at).toLocaleDateString()}</td>
                <td className="px-2 py-2">{names[c.user_id] ?? c.user_id.slice(0, 8)}</td>
                <td className="px-2 py-2 text-xs">{c.kind === "add_lawn" ? "Added lawn" : "Correction"} · {c.cadence}</td>
                <td className="px-2 py-2">{sizeName(c.selected_size)}</td>
                <td className="px-2 py-2 text-xs">{c.status}{c.apply_error ? ` — ${c.apply_error}` : ""}</td>
                <td className="px-2 py-2"><Input aria-label="Measured turf sq ft" type="number" min={1} className="w-28" value={draft[c.id] ?? ""} onChange={(e) => setDraft((x) => ({ ...x, [c.id]: e.target.value }))} />{d && <div className="text-xs font-semibold">{sizeName(d)}{differs ? " · differs" : ""}</div>}</td>
                <td className="px-2 py-2"><Button size="sm" disabled={busy === c.id || !(n > 0)} onClick={() => run(c.id, { action: "verify", change_id: c.id, measured_sqft: Math.round(n) })}>Save</Button></td>
              </tr>
            );
          })}
          {open.length === 0 && <tr><td colSpan={7} className="px-2 py-4 text-center text-muted-foreground">Nothing waiting.</td></tr>}
        </tbody>
      </table>
      </div>

      <div>
        <h3 className="text-sm font-bold">Correct a lawn on a paid plan</h3>
        <p className="text-xs text-muted-foreground">Use when a Pro reports a bigger yard. Re-measure the turf from above and enter it here.</p>
        <ul className="mt-2 space-y-2">
          {subs.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="min-w-[16rem]">{names[s.user_id] ?? s.user_id.slice(0, 8)} · {lawnSize(s.plan_lines)}{s.lawn_measured_sqft ? ` · ~${s.lawn_measured_sqft.toLocaleString()} sq ft` : ""}</span>
              <Input aria-label="Re-measured turf sq ft" type="number" min={1} className="w-28" value={draft[`s:${s.id}`] ?? ""} onChange={(e) => setDraft((x) => ({ ...x, [`s:${s.id}`]: e.target.value }))} />
              <Button size="sm" variant="outline" disabled={busy === s.id || !(Number(draft[`s:${s.id}`]) > 0)} onClick={() => run(s.id, { action: "correct", subscription_id: s.id, measured_sqft: Math.round(Number(draft[`s:${s.id}`])), source: "pro_report" })}>Apply measurement</Button>
            </li>
          ))}
          {subs.length === 0 && <li className="text-xs text-muted-foreground">No paid lawn plans yet.</li>}
        </ul>
      </div>

      {changes.some((c) => !["pending_verification", "failed"].includes(c.status)) && (
        <ul className="space-y-1 text-xs">
          {changes.filter((c) => !["pending_verification", "failed"].includes(c.status)).slice(-20).reverse().map((c) => (
            <li key={c.id}>{names[c.user_id] ?? ""} · {c.kind === "add_lawn" ? "added lawn" : "correction"} · ~{c.measured_sqft?.toLocaleString()} sq ft · {sizeName(c.selected_size)} → <strong>{sizeName(c.verified_size)}</strong> · {money(c.old_monthly_cents)} → {money(c.new_monthly_cents)} · {c.status === "awaiting_customer" ? "waiting on customer" : c.status}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AdminLawnVerification() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [recent, setRecent] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const cols = "id, created_at, first_name, last_name, email, street, city, zip, status, founding, founding_number, lawn_selected_size, lawn_measured_sqft, lawn_verified_size, lawn_verified_at, lawn_size_confirmation, is_test_row, lawn_measure_source, lawn_measure_confidence, lawn_measure_evidence";
  const [review, setReview] = useState<(Row & { lawn_measure_source?: string | null; lawn_measure_confidence?: number | null; lawn_measure_evidence?: Record<string, string | number | null> | null })[]>([]);

  const load = useCallback(async () => {
    const [{ data: q, error }, { data: done }, { data: flagged }] = await Promise.all([
      supabase.from("reservations").select(cols).contains("services", ["lawn"]).is("lawn_verified_at", null).in("status", ["reserved", "invited"]).order("created_at", { ascending: true }),
      supabase.from("reservations").select(cols).contains("services", ["lawn"]).not("lawn_verified_at", "is", null).order("lawn_verified_at", { ascending: false }).limit(25),
      supabase.from("reservations").select(cols).contains("services", ["lawn"]).eq("lawn_measure_review", true).in("status", ["reserved", "invited"]).order("created_at", { ascending: true }),
    ]);
    setReview((flagged ?? []) as never);
    if (error) { toast.error("Admins only"); setRows([]); return; }
    setRows((q ?? []) as Row[]);
    setRecent((done ?? []) as Row[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  // Rows whose entered measurement changes the size sort to the top, in amber.
  const sorted = useMemo(() => {
    const list = (rows ?? []).map((r) => {
      const n = Number(draft[r.id]);
      const derived = n > 0 ? lawnBandFromSqFt(n) : null;
      const differs = derived !== null && derived !== (r.lawn_selected_size ?? "custom");
      return { r, derived, differs };
    });
    return [...list.filter((x) => x.differs), ...list.filter((x) => !x.differs)];
  }, [rows, draft]);

  async function verify(r: Row) {
    const n = Math.round(Number(draft[r.id]));
    if (!(n > 0)) { toast.error("Enter the measured turf sq ft"); return; }
    setBusy(r.id);
    const { data, error } = await supabase.functions.invoke("lawn-verification", { body: { action: "verify", reservation_id: r.id, measured_sqft: n } });
    setBusy(null);
    if (error || !data?.ok) { toast.error(`Not saved: ${data?.error ?? error?.message ?? "error"}`); return; }
    const k = data.result.kind as string;
    toast.success(k === "size_up" ? `Moved up to ${sizeName(data.result.verified_size)} — waiting on customer confirmation (email ${data.email_status})`
      : k === "size_down" ? `Moved down to ${sizeName(data.result.verified_size)} — customer told (email ${data.email_status})`
      : k === "quote" ? `Over 12,000 sq ft — custom quote (email ${data.email_status})` : "Verified — size matches");
    setDraft((d) => { const c = { ...d }; delete c[r.id]; return c; });
    void load();
  }

  async function approve(id: string) {
    setBusy(id);
    const { error } = await supabase.rpc("admin_lawn_measure_approve", { _reservation: id });
    setBusy(null);
    if (error) { toast.error(`Not saved: ${error.message}`); return; }
    toast.success("Measurement approved");
    void load();
  }

  return (
    <main className="min-h-screen bg-background px-4 py-8 sm:px-8">
      <Helmet><title>Lawn verification | Tidy Admin</title></Helmet>
      <div className="mx-auto min-w-0 max-w-6xl space-y-6">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-foreground">Lawn verification</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Measure turf only from aerial imagery — never the house, driveway, walkways, patio, pool or decking. Small ≤ 3,000 · Standard ≤ 7,000 · Large ≤ 12,000 · above 12,000 is a custom quote.
            New lawn reservations are measured automatically; anything uncertain appears under “Lawn measurements to review”. Size-ups wait for the customer to confirm; size-downs apply automatically.
          </p>
          <p className="mt-2 text-sm font-semibold text-foreground" data-testid="lawn-unverified-count">{rows ? `${rows.length} unverified` : "Loading…"}</p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm" data-testid="lawn-queue">
            <thead className="bg-muted/50 text-xs text-muted-foreground"><tr>
              {["Reserved", "Customer", "Address", "ZIP", "Selected", "Measured turf sq ft", "Verified size", ""].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}
            </tr></thead>
            <tbody>
              {sorted.map(({ r, derived, differs }) => (
                <tr key={r.id} data-testid="lawn-row" data-differs={differs || undefined} className={`border-t border-border align-top ${differs ? "bg-gold/15" : ""}`}>
                  <td className="px-3 py-2 text-xs tabular-nums">{new Date(r.created_at).toLocaleDateString()}</td>
                  <td className="px-3 py-2"><div className="font-semibold">{r.first_name} {r.last_name}{r.is_test_row && <span className="ml-1 text-xs text-destructive">TEST</span>}</div><div className="text-xs text-muted-foreground">{r.email}{r.founding ? ` · Founding #${r.founding_number ?? "—"}` : ""}</div></td>
                  <td className="px-3 py-2 text-xs">{r.street}{r.city ? `, ${r.city}` : ""}</td>
                  <td className="px-3 py-2 tabular-nums">{r.zip}</td>
                  <td className="px-3 py-2">{sizeName(r.lawn_selected_size ?? "custom")}</td>
                  <td className="px-3 py-2"><Input aria-label={`Measured turf sq ft for ${r.first_name}`} inputMode="numeric" type="number" min={1} className="w-32" value={draft[r.id] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [r.id]: e.target.value }))} /></td>
                  <td className={`px-3 py-2 font-semibold ${differs ? "text-foreground" : "text-muted-foreground"}`} data-testid="derived-size">{derived ? sizeName(derived) : "—"}{differs && <div className="text-xs font-medium">differs from selected</div>}</td>
                  <td className="px-3 py-2"><Button size="sm" disabled={busy === r.id || !(Number(draft[r.id]) > 0)} onClick={() => verify(r)}>Save</Button></td>
                </tr>
              ))}
              {rows && rows.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">Every lawn reservation is verified.</td></tr>}
            </tbody>
          </table>
        </div>

        <section className="rounded-lg border border-border bg-card p-4" data-testid="lawn-measure-review">
          <h2 className="text-sm font-bold">Lawn measurements to review ({review.length})</h2>
          <p className="mt-1 text-xs text-muted-foreground">Measured automatically from county property records (lot − building − estimated hardscape), or the ZIP typical size when no parcel matched. Payment is never held; the customer's size is never raised automatically. Approve, or enter your own turf sq ft to correct it.</p>
          <ul className="mt-3 space-y-2 text-sm">
            {review.map((r) => { const ev = r.lawn_measure_evidence ?? {}; return (
              <li key={r.id} className="flex flex-wrap items-center gap-2 border-t border-border pt-2">
                <span className="font-semibold">{r.first_name} {r.last_name}{r.is_test_row && <span className="ml-1 text-xs text-destructive">TEST</span>}</span>
                <span className="text-xs">{r.street} · {r.zip}</span>
                <span className="text-xs">~{r.lawn_measured_sqft?.toLocaleString()} sq ft ({r.lawn_measure_source === "parcel" ? "county parcel" : "ZIP typical"}, {Math.round(Number(r.lawn_measure_confidence ?? 0) * 100)}%) · estimate {sizeName(String(ev.estimated_size ?? ""))} · kept {sizeName(r.lawn_verified_size)}{ev.review_reason === "estimate_larger" ? " · estimate is larger" : ev.reason === "condo" ? " · condo" : ""}</span>
                {ev.parcel_url && <a className="text-xs underline" href={String(ev.parcel_url)} target="_blank" rel="noreferrer">Parcel</a>}
                {ev.satellite_url && <a className="text-xs underline" href={String(ev.satellite_url)} target="_blank" rel="noreferrer">Satellite</a>}
                <Input aria-label={`Corrected turf sq ft for ${r.first_name}`} inputMode="numeric" type="number" min={1} className="h-8 w-28" value={draft[r.id] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [r.id]: e.target.value }))} />
                <Button size="sm" variant="outline" disabled={busy === r.id || !(Number(draft[r.id]) > 0)} onClick={() => verify(r)}>Correct</Button>
                <Button size="sm" disabled={busy === r.id} onClick={() => approve(r.id)}>Approve</Button>
              </li>); })}
            {review.length === 0 && <li className="text-muted-foreground">Nothing to review.</li>}
          </ul>
        </section>

        <PaidMemberLawn />

        {recent.length > 0 && (
          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="text-sm font-bold">Recently verified</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {recent.map((r) => (
                <li key={r.id}>{r.first_name} {r.last_name} · {r.zip} · ~{r.lawn_measured_sqft?.toLocaleString()} sq ft · {sizeName(r.lawn_selected_size)} → <strong>{sizeName(r.lawn_verified_size)}</strong> · {r.lawn_size_confirmation === "pending" ? "waiting on customer" : r.lawn_size_confirmation ?? "—"} · {r.status}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}
