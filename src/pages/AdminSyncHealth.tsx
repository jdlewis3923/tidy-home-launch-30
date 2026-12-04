import "@/styles/area-utilities.css";
/** AdminSyncHealth — /admin/sync-health. Latest DB vs Stripe vs Jobber vs Connecteam reconciliation (jobber-sync sync_health). */
import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useHasRoleState } from "@/hooks/useHasRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { FunctionsHttpError } from "@supabase/supabase-js";

type Diff = { system: string; field: string; db?: unknown; provider?: unknown; safe: boolean; subscription_id?: string; jobber_visit_id?: string };
type GooglePreview = { dry_run: boolean; published: boolean; location: string; review_url: string; consent_version: string; photos: { kind: string; url: string }[]; requests: { method: string; path: string; body: Record<string, unknown> }[] };
type Health = { checked_at: string; subscriptions_checked: number; visits_checked: number; diffs: Diff[]; repaired: { action: string }[]; dead_letters: { id: string; event: string; error_message: string; created_at: string }[]; unsafe: number };

export default function AdminSyncHealth() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  const [h, setH] = useState<Health | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [visitId, setVisitId] = useState("");
  const [privacyReviewed, setPrivacyReviewed] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<GooglePreview | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from("integration_logs").select("detail,created_at").eq("source", "jobber").eq("event", "sync_health").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) setErr(error.message); else setH((data?.detail as unknown as Health) ?? null);
  }, []);
  useEffect(() => { if (hasRole) void load(); }, [hasRole, load]);
  const run = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase.functions.invoke("jobber-sync", { body: { action: "sync_health" } });
    if (error) setErr(error.message);
    await load(); setBusy(false);
  };
  const runPhotoPreview = async () => {
    setPhotoBusy(true); setPhotoErr(null); setPreview(null);
    const { data, error } = await supabase.functions.invoke("google-photo-preview", { body: { action: "preview", visit_id: visitId.trim(), privacy_reviewed: privacyReviewed } });
    if (error) {
      const details = error instanceof FunctionsHttpError ? await error.context.text() : error.message;
      try { setPhotoErr(JSON.parse(details).error ?? details); } catch { setPhotoErr(details); }
    } else if (!data?.ok) setPhotoErr(data?.error ?? "Could not build the dry run.");
    else setPreview(data as GooglePreview);
    setPhotoBusy(false);
  };
  if (isLoading) return null;
  if (!hasRole) return <Navigate to="/" replace />;
  const unsafe = h?.diffs.filter((d) => !d.safe) ?? [];
  const fixed = h?.diffs.filter((d) => d.safe) ?? [];
  return (
    <main className="admin-page">
      <Helmet><title>Sync health · Tidy Admin</title><meta name="robots" content="noindex,nofollow" /></Helmet>
      <header className="admin-page-header px-6 py-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Sync health</h1>
          <p className="mt-2 text-sm text-muted-foreground">Plans, Stripe, Jobber and Connecteam compared every night and after changes.</p>
        </div>
        <Button onClick={run} disabled={busy}>{busy ? "Checking…" : "Check now"}</Button>
      </header>
      <div className="mx-auto max-w-5xl px-5 py-8 space-y-6">
        {err && <p role="alert" className="text-destructive">{err}</p>}
        {!h ? <p className="text-muted-foreground">No check has run yet.</p> : (
          <>
            <div className="grid gap-4 sm:grid-cols-4">
              {[["Last check", new Date(h.checked_at).toLocaleString("en-US", { timeZone: "America/New_York" })], ["Plans checked", h.subscriptions_checked], ["Visits checked", h.visits_checked], ["Need you", h.unsafe]].map(([k, v]) => (
                <div key={String(k)} className="rounded-lg border border-border bg-card p-4"><p className="text-sm text-muted-foreground">{k}</p><p className="mt-1 text-2xl font-semibold">{v}</p></div>
              ))}
            </div>
            <Section title="Needs you" empty="Nothing needs you.">{unsafe.map((d, i) => <DiffRow key={i} d={d} />)}</Section>
            <Section title={`Fixed automatically (${h.repaired.length})`} empty="Nothing needed fixing.">{fixed.map((d, i) => <DiffRow key={i} d={d} />)}</Section>
            <Section title="Failed writes, last 24 hours" empty="No failed writes.">{h.dead_letters.map((l) => <li key={l.id} className="text-sm"><b>{l.event}</b> · {new Date(l.created_at).toLocaleString("en-US", { timeZone: "America/New_York" })}<br /><span className="text-muted-foreground break-all">{l.error_message}</span></li>)}</Section>
          </>
        )}
        <section className="rounded-lg border border-border bg-card p-5 space-y-4" aria-labelledby="google-photo-preview">
          <div>
            <h2 id="google-photo-preview" className="text-lg font-semibold">Google photo dry run</h2>
            <p className="mt-1 text-sm text-muted-foreground">Build the exact before/after requests for the verified Tidy listing. Current member consent is required. Nothing is published.</p>
          </div>
          <label className="block text-sm font-medium" htmlFor="google-visit-id">Completed Jobber visit ID</label>
          <Input id="google-visit-id" value={visitId} onChange={event => setVisitId(event.target.value)} placeholder="UUID" className="font-mono" />
          <label className="flex items-start gap-3 text-sm leading-5">
            <Checkbox checked={privacyReviewed} onCheckedChange={value => setPrivacyReviewed(value === true)} className="mt-0.5" />
            <span>I reviewed both photos: no faces, house numbers, plates or other identifying details are visible.</span>
          </label>
          <Button type="button" variant="outline" onClick={runPhotoPreview} disabled={photoBusy || !visitId.trim() || !privacyReviewed}>{photoBusy ? "Building…" : "Build dry run"}</Button>
          {photoErr && <p role="alert" className="text-sm text-destructive">{photoErr}</p>}
          {preview && <div className="space-y-4 rounded-lg border border-border bg-background p-4">
            <p className="text-sm"><b>Dry run only — nothing published.</b><br /><span className="text-muted-foreground">{preview.location} · consent {preview.consent_version}</span></p>
            <div className="grid gap-3 sm:grid-cols-2">{preview.photos.map(photo => <figure key={photo.kind}><img src={photo.url} alt={`${photo.kind} visit`} className="aspect-[4/3] w-full rounded-lg object-cover" /><figcaption className="mt-1 text-sm capitalize text-muted-foreground">{photo.kind}</figcaption></figure>)}</div>
            <div className="space-y-2">{preview.requests.map((request, index) => <pre key={index} className="overflow-x-auto rounded-lg bg-muted p-3 text-xs"><code>{JSON.stringify({ ...request, body: { ...request.body, sourceUrl: "<private signed URL>" } }, null, 2)}</code></pre>)}</div>
            <a href={preview.review_url} target="_blank" rel="noreferrer" className="text-sm font-medium text-primary underline">Open the listing’s real review form</a>
          </div>}
        </section>
      </div>
    </main>
  );
}
function Section({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return <section className="rounded-lg border border-border bg-card p-5"><h2 className="text-lg font-semibold">{title}</h2>{children.length ? <ul className="mt-3 space-y-3">{children}</ul> : <p className="mt-2 text-sm text-muted-foreground">{empty}</p>}</section>;
}
function DiffRow({ d }: { d: Diff }) {
  return <li className="text-sm"><b className="capitalize">{d.system}</b> · {d.field}<br /><span className="text-muted-foreground">Ours: {JSON.stringify(d.db ?? null)} · Theirs: {JSON.stringify(d.provider ?? null)} · {d.subscription_id ?? d.jobber_visit_id}</span></li>;
}
