import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { rangeStart, stepRates, type FunnelReport } from "@/lib/foundingFunnel";

/** Compact today's /founding funnel on the Command center; links to /admin/funnel. */
export default function FunnelSummaryCard() {
  const q = useQuery({
    queryKey: ["founding-dropoff", "today-card"],
    refetchInterval: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_founding_dropoff", { _since: rangeStart("today") });
      if (error) throw error;
      return data as unknown as FunnelReport;
    },
  });
  const r = q.data;
  const top = r?.causes?.[0];
  return (
    <Link to="/admin/funnel" className="block rounded-lg border border-border bg-card p-5 text-foreground transition hover:border-primary focus-visible:ring-2 focus-visible:ring-ring">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Founding funnel · today</h2>
        <span className="flex items-center gap-1 text-sm text-primary">Open funnel <ArrowUpRight className="h-4 w-4" /></span>
      </div>
      {q.isError && <p className="mt-3 text-sm text-destructive">Couldn't load the funnel.</p>}
      {!r && !q.isError && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}
      {r && (
        <>
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {stepRates(r.steps).map((s) => (
              <div key={s.key} className="rounded-md bg-muted/50 p-2 text-center">
                <p className="text-2xl font-semibold tabular-nums">{s.sessions}</p>
                <p className="text-[11px] leading-tight text-muted-foreground">{s.label}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            {r.hanger_scans_today} hanger scans · {r.partial_leads} unfinished reservations
            {r.tech_failures > 0 && <span className="font-semibold text-destructive"> · {r.tech_failures} technical failures</span>}
            {top && <> · Top drop-off: {top.cause} ({top.sessions})</>}
          </p>
        </>
      )}
    </Link>
  );
}
