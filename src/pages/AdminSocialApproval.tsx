import "@/styles/area-utilities.css";
/**
 * /admin/social-approval — the curated twice-daily posts waiting for the owner.
 * Nothing here publishes by itself: Approve schedules a draft for its slot, Reject archives it.
 */
import { useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useHasRoleState } from "@/hooks/useHasRole";
import { CHANNEL_NAMES } from "@/lib/socialSlots";

type Slide = { url: string; alt: string };
type Row = { id: string; channel: string; scheduled_for: string; caption: string | null; status: string; slides: Slide[] | null; notes: string | null; archived_at: string | null };
const ET = "America/New_York";
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: ET }).format(new Date(iso));
const dayLabel = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: ET, weekday: "long", month: "long", day: "numeric" }).format(new Date(iso));
const timeLabel = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: ET, hour: "numeric", minute: "2-digit" }).format(new Date(iso)) + " ET";
const button = (notes: string | null) => { const m = /^cta: (\S+)(?: (\S+))?$/m.exec(notes ?? ""); return m ? `${m[1] === "BOOK" ? "Book" : m[1] === "CALL" ? "Call" : "Learn more"} button${m[2] ? ` → ${m[2].replace("https://", "")}` : ""}` : null; };
const STATE: Record<string, { label: string; tone: string }> = {
  draft: { label: "Waiting for approval", tone: "bg-amber-100 text-amber-900" },
  scheduled: { label: "Approved", tone: "bg-emerald-100 text-emerald-900" },
  posted: { label: "Posted", tone: "bg-emerald-100 text-emerald-900" },
  archived: { label: "Rejected", tone: "bg-slate-200 text-slate-700" },
};

export default function AdminSocialApproval() {
  const { hasRole, isLoading } = useHasRoleState("admin");
  const qc = useQueryClient();
  const [note, setNote] = useState<string | null>(null);
  const [show, setShow] = useState<"waiting" | "all">("waiting");
  const q = useQuery({
    queryKey: ["social-approval"], enabled: !!hasRole,
    queryFn: async () => {
      const { data, error } = await supabase.from("social_launch_posts")
        .select("id, channel, scheduled_for, caption, status, slides, notes, archived_at")
        .like("source_key", "conv:%").order("scheduled_for").limit(400);
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });
  const act = useMutation({
    mutationFn: async ({ ids, approve }: { ids: string[]; approve: boolean }) => {
      const { data, error } = await supabase.rpc((approve ? "admin_social_approve" : "admin_social_reject") as never, { _ids: ids } as never);
      if (error) throw error;
      return data as unknown as { approved?: number; rejected?: number; time_passed?: number };
    },
    onSuccess: r => {
      setNote(r.rejected != null ? `${r.rejected} rejected.` : `${r.approved} approved.${r.time_passed ? ` ${r.time_passed} could not be approved: the posting time has passed.` : ""}`);
      qc.invalidateQueries({ queryKey: ["social-approval"] });
    },
    onError: e => setNote(`That did not save: ${e instanceof Error ? e.message : "unknown error"}`),
  });
  const days = useMemo(() => {
    const now = Date.now(); const out = new Map<string, Row[]>();
    for (const r of q.data ?? []) {
      if (show === "waiting" && (r.status !== "draft" || new Date(r.scheduled_for).getTime() <= now)) continue;
      const k = dayKey(r.scheduled_for); out.set(k, [...(out.get(k) ?? []), r]);
    }
    return [...out.entries()];
  }, [q.data, show]);
  if (isLoading) return null;
  if (!hasRole) return <Navigate to="/" replace />;
  const waiting = (q.data ?? []).filter(r => r.status === "draft" && new Date(r.scheduled_for).getTime() > Date.now());
  return <main className="mx-auto max-w-[1120px] px-4 py-8" data-testid="social-approval">
    <Link to="/admin/social" className="text-sm text-primary underline">Social calendar</Link>
    <h1 className="mt-2 text-2xl font-bold text-foreground">Approve social posts</h1>
    <p className="mt-1 text-sm text-muted-foreground">Two posts a day on every channel, each channel written its own way. Nothing below goes out until you approve it. Approved Facebook, Instagram, LinkedIn and Google posts publish by themselves at the time shown; Nextdoor posts are posted by hand.</p>
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-foreground" data-testid="social-approval-count">{waiting.length} waiting for approval</span>
      <button type="button" className="rounded-full border border-border px-3 py-1 text-xs font-semibold text-foreground" onClick={() => setShow(show === "waiting" ? "all" : "waiting")}>{show === "waiting" ? "Show approved and rejected too" : "Show only waiting"}</button>
    </div>
    {note && <p role="status" className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm font-semibold text-foreground">{note}</p>}
    {q.isLoading && <p className="mt-6 text-sm text-muted-foreground">Loading the posts…</p>}
    {q.isError && <p className="mt-6 text-sm text-destructive">The posts could not load.</p>}
    {q.data && days.length === 0 && <p className="mt-6 text-sm text-muted-foreground">Nothing is waiting for approval.</p>}
    {days.map(([k, rows]) => {
      const open = rows.filter(r => r.status === "draft" && new Date(r.scheduled_for).getTime() > Date.now()).map(r => r.id);
      return <section key={k} className="mt-10" data-testid={`social-approval-day-${k}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2">
          <h2 className="text-lg font-bold text-foreground">{dayLabel(rows[0].scheduled_for)}</h2>
          {open.length > 0 && <button type="button" disabled={act.isPending} onClick={() => act.mutate({ ids: open, approve: true })} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">Approve all {open.length} for this day</button>}
        </div>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          {rows.map(r => {
            const s = r.slides?.[0]; const st = STATE[r.status] ?? { label: r.status, tone: "bg-slate-200 text-slate-700" }; const b = button(r.notes);
            const can = r.status === "draft" && new Date(r.scheduled_for).getTime() > Date.now();
            return <article key={r.id} className="overflow-hidden rounded-xl border border-border bg-white text-slate-900" data-testid="social-approval-post">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <p className="m-0 text-sm font-semibold">{CHANNEL_NAMES[r.channel] ?? r.channel} · {timeLabel(r.scheduled_for)}</p>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${st.tone}`}>{r.status === "draft" && !can ? "Time passed, not sent" : st.label}</span>
              </div>
              {(r.slides ?? []).length > 1 && <p className="m-0 px-4 pb-2 text-xs font-semibold text-slate-500">Carousel · {(r.slides ?? []).length} images, in this order</p>}
              {(r.slides ?? []).map(x => <img key={x.url} src={x.url} alt={x.alt} loading="lazy" className="block max-h-[520px] w-full border-b border-white bg-slate-100 object-contain" />)}
              {!s && <p className="m-0 px-4 text-xs font-semibold text-slate-500">Text-only post, no image</p>}
              <p className="m-0 whitespace-pre-wrap break-words px-4 pt-3 text-sm leading-relaxed">{r.caption}</p>
              {b && <p className="m-0 px-4 pt-2 text-xs font-semibold text-blue-700">{b}</p>}
              {r.channel === "nextdoor" && <p className="m-0 px-4 pt-2 text-xs text-slate-500">Posted by hand on Nextdoor after approval.</p>}
              <div className="flex gap-3 px-4 py-4">
                <button type="button" disabled={!can || act.isPending} onClick={() => act.mutate({ ids: [r.id], approve: true })} className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">Approve</button>
                <button type="button" disabled={r.status !== "draft" || act.isPending} onClick={() => act.mutate({ ids: [r.id], approve: false })} className="rounded-full border border-border px-4 py-2 text-sm font-semibold text-slate-900 disabled:opacity-40">Reject</button>
              </div>
            </article>;
          })}
        </div>
      </section>;
    })}
  </main>;
}
