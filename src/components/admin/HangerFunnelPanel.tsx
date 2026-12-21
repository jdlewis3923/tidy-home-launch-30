import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type Placement = {
  src: string;
  label: string;
  scans: number;
  zip_picked: number;
  reached_price: number;
  reservation_submitted: number;
  attributed_reservations: number;
};
type Period = {
  starts_at: string;
  unique_scans: number;
  zip_picked: number;
  reached_price: number;
  reservation_submitted: number;
  attributed_reservations: number;
  zips: Record<string, number>;
  placements: Placement[];
};
type Report = { generated_at: string; campaign_start: string; last_12h: Period; campaign: Period };

function PeriodTable({ title, period }: { title: string; period: Period }) {
  const zips = Object.entries(period.zips ?? {});
  return (
    <div className="rounded-md border border-border p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-xs text-muted-foreground">{period.unique_scans} unique scans</p>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="py-1 pr-3">Printed placement</th>
              <th className="py-1 pr-3">Scans</th>
              <th className="py-1 pr-3">ZIP picked</th>
              <th className="py-1 pr-3">Reached price</th>
              <th className="py-1 pr-3">Submitted</th>
              <th className="py-1">Reservations</th>
            </tr>
          </thead>
          <tbody>
            {period.placements.map((p) => (
              <tr key={p.src} className="border-t border-border">
                <td className="py-2 pr-3 font-medium">{p.label}</td>
                <td className="py-2 pr-3 tabular-nums">{p.scans}</td>
                <td className="py-2 pr-3 tabular-nums">{p.zip_picked}</td>
                <td className="py-2 pr-3 tabular-nums">{p.reached_price}</td>
                <td className="py-2 pr-3 tabular-nums">{p.reservation_submitted}</td>
                <td className="py-2 tabular-nums">{p.attributed_reservations}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        All placements: ZIP picked {period.zip_picked} · Reached price {period.reached_price} · Reservation submitted {period.reservation_submitted} · Reservations attributed {period.attributed_reservations}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">ZIPs picked: {zips.length ? zips.map(([zip, n]) => `${zip} (${n})`).join(" · ") : "none"}</p>
    </div>
  );
}

export default function HangerFunnelPanel({ includeBots = false }: { includeBots?: boolean }) {
  const q = useQuery({
    queryKey: ["admin-hanger-funnel", includeBots],
    refetchInterval: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_hanger_funnel", { _campaign_start: null, _now: new Date().toISOString(), _include_bots: includeBots });
      if (error) throw error;
      return data as unknown as Report;
    },
  });

  const drops = useQuery({
    queryKey: ["admin-hanger-drops"],
    queryFn: async () => {
      const { data, error } = await supabase.from("hanger_drop").select("quantity, cost");
      if (error) throw error;
      return (data ?? []).reduce((a, d) => ({ doors: a.doors + (d.quantity ?? 0), cost: a.cost + Number(d.cost ?? 0) }), { doors: 0, cost: 0 });
    },
  });
  const doors = drops.data?.doors ?? 0;
  const scans = q.data?.campaign.unique_scans ?? 0;

  return (
    <section className="admin-page-surface rounded-lg border p-4 space-y-4" aria-label="Door hangers">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold">Door hangers</h2>
          <p className="text-xs text-muted-foreground">{includeBots ? "Unique sessions including bots; test and admin activity excluded." : "Real unique sessions; bots, test and admin activity excluded."}</p>
        </div>
        {q.data && <p className="text-xs text-muted-foreground">Updated {new Date(q.data.generated_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</p>}
      </div>
      {q.error ? (
        <p className="text-sm text-destructive">Could not load the hanger report.</p>
      ) : !q.data ? (
        <p className="text-sm text-muted-foreground">Loading hanger response…</p>
      ) : (
        <>
          <div className="grid gap-3">
            <PeriodTable title="Last 12 hours" period={q.data.last_12h} />
            <PeriodTable title="Campaign to date" period={q.data.campaign} />
          </div>
          {doors > 0 && (
            <p className="text-sm">
              Doors delivered {doors.toLocaleString("en-US")} · {scans} scans = <strong>{((scans / doors) * 1000).toFixed(2)} per 1,000 doors</strong>
              {drops.data && drops.data.cost > 0 && scans > 0 && <> · ${(drops.data.cost / scans).toFixed(2)} per scan</>}
            </p>
          )}
          <p className="text-xs text-muted-foreground">Printed codes: hanger-foot = TOP reserve card · hanger-front = BOTTOM navy bar · hanger-ref = back referral QR. Placement totals can overlap when one session scans more than one code.</p>
        </>
      )}
    </section>
  );
}
