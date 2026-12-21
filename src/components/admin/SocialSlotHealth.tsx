/** Admin Health: social posts that did not go out within 30 minutes of their slot (last 7 days). Read-only. */
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { slotLabel } from "@/lib/socialSlots";

type Late = { id: string; channel: string; scheduled_for: string; status: string; title: string | null; reason: string };

export default function SocialSlotHealth() {
  const q = useQuery({
    queryKey: ["social-overdue-slots"], refetchInterval: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("social_overdue_slots" as never);
      if (error) throw error;
      return (data ?? []) as unknown as Late[];
    },
  });
  const rows = q.data ?? [];
  return <section className="mt-8 rounded-xl border border-border bg-card p-4" data-testid="social-slot-health">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-lg font-bold text-foreground">Social posting slots</h2>
      <Link to="/admin/social-approval" className="text-sm text-primary underline">Approve posts</Link>
    </div>
    <p className="mt-1 text-sm text-muted-foreground">A post shows here when it is 30 minutes past its time and still not out. Last 7 days.</p>
    {q.isLoading && <p className="mt-3 text-sm text-muted-foreground">Checking…</p>}
    {q.isError && <p className="mt-3 text-sm text-destructive">The slot check could not load.</p>}
    {q.data && rows.length === 0 && <p className="mt-3 text-sm font-semibold text-emerald-700" data-testid="social-slot-ok">Every slot in the last 7 days went out.</p>}
    {rows.length > 0 && <ul className="mt-3 space-y-2" data-testid="social-slot-late">
      {rows.map(r => <li key={r.id} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-slate-900">
        <span className="font-semibold">{slotLabel(r.channel, r.scheduled_for)}</span>
        <span className="block text-slate-700">{r.reason}</span>
      </li>)}
    </ul>}
  </section>;
}
