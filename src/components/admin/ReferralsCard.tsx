import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Counts = { signups: number; share_clicks: number; by_channel: Record<string, number>; nudges_sent: number; credits_cents?: number; monthly_credits?: number };

/** Give $50 / Get $50 totals on the admin home: real reservations and share taps only (tests and bots excluded). */
export default function ReferralsCard() {
  const q = useQuery({
    queryKey: ["admin-referral-counts"],
    refetchInterval: 300_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_referral_counts" as never);
      if (error) throw error;
      return data as unknown as Counts;
    },
  });
  const r = q.data;
  const ch = r?.by_channel ?? {};
  return (
    <Link to="/admin/reservations" className="block rounded-lg border border-border bg-card p-5 text-foreground transition hover:border-primary focus-visible:ring-2 focus-visible:ring-ring" data-testid="admin-referrals-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Referrals · $50, plus $10 a month</h2>
        <span className="flex items-center gap-1 text-sm text-primary">Open reservations <ArrowUpRight className="h-4 w-4" /></span>
      </div>
      {q.isError && <p className="mt-3 text-sm text-destructive">Couldn't load referrals.</p>}
      {!r && !q.isError && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}
      {r && (
        <>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[{ n: r.signups, label: "Referred reservations" }, { n: r.share_clicks, label: "Share taps" }, { n: r.nudges_sent, label: "Follow-ups sent" }].map((s) => (
              <div key={s.label} className="rounded-md bg-muted/50 p-2 text-center">
                <p className="text-2xl font-semibold tabular-nums">{s.n}</p>
                <p className="text-[11px] leading-tight text-muted-foreground">{s.label}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted-foreground" data-testid="admin-referral-credits">Referral credits given: ${((r.credits_cents ?? 0) / 100).toFixed(0)} ({r.monthly_credits ?? 0} monthly $10 credits). Counted as acquisition cost under Marketing.</p>
          <p className="mt-1 text-sm text-muted-foreground">Share taps: {ch.text ?? 0} text · {ch.whatsapp ?? 0} WhatsApp · {ch.copy ?? 0} copy link</p>
        </>
      )}
    </Link>
  );
}
