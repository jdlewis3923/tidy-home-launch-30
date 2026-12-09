import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { QUEUE_LABEL, QUEUE_TIME, queueHealth, shortDate, type QueueChannel } from "@/lib/socialQueue";

const TONE = { ok: "bg-emerald-100 text-emerald-900", low: "bg-amber-100 text-amber-900", critical: "bg-red-100 text-red-900" } as const;
const WORD = { ok: "Healthy", low: "Topping up", critical: "Running low" } as const;

/** Social queue on the admin home: days queued in a row per channel, the reserve behind them and the last post that went out. */
export default function SocialQueueCard() {
  const q = useQuery({
    queryKey: ["admin-social-queue"],
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_social_queue" as never);
      if (error) throw error;
      return data as unknown as QueueChannel[];
    },
  });
  return (
    <Link to="/admin/social" className="block rounded-lg border border-border bg-card p-5 text-foreground transition hover:border-primary focus-visible:ring-2 focus-visible:ring-ring" data-testid="admin-social-queue-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Social queue</h2>
        <span className="flex items-center gap-1 text-sm text-primary">Open social calendar <ArrowUpRight className="h-4 w-4" /></span>
      </div>
      {q.isError && <p className="mt-3 text-sm text-destructive">Couldn't load the social queue.</p>}
      {!q.data && !q.isError && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}
      {q.data && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {q.data.map((c) => {
            const h = queueHealth(c.days_ahead);
            return (
              <div key={c.channel} className="rounded-md bg-muted/50 p-3" data-testid={`social-queue-${c.channel}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{QUEUE_LABEL[c.channel]}</p>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONE[h]}`}>{WORD[h]}</span>
                </div>
                <p className="mt-2 text-3xl font-semibold tabular-nums">{c.days_ahead}<span className="ml-1 text-sm font-normal text-muted-foreground">days queued</span></p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {c.queued_through ? `One post a day through ${shortDate(c.queued_through)} · ${QUEUE_TIME[c.channel]}` : `Nothing queued for tomorrow · ${QUEUE_TIME[c.channel]}`}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{c.reserve} reserve posts ready</p>
                <p className="mt-1 text-sm text-muted-foreground">Last successful post: {c.last_posted_at ? shortDate(c.last_posted_at) : "none yet"}</p>
                {c.unconfirmed > 0 && <p className="mt-1 text-sm text-amber-800">{c.unconfirmed} not confirmed live</p>}
              </div>
            );
          })}
        </div>
      )}
    </Link>
  );
}
