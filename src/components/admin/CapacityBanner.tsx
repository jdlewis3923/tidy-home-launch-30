import "@/styles/area-utilities.css";
/**
 * CapacityBanner — reads the hiring-triggers report (the single source of truth
 * for capacity/saturation). Silent when every service is green.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Svc = { service: string; label: string; color: string; saturation_pct: number | null; forecast_pct: number | null; next_action: string };
const RANK: Record<string, number> = { green: 0, yellow: 1, orange: 2, red: 3 };

export default function CapacityBanner() {
  const [worst, setWorst] = useState<Svc | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(() =>
    typeof window === "undefined" ? null : window.localStorage.getItem("tidy-capacity-dismissed"),
  );

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const { data, error } = await supabase.functions.invoke("hiring-triggers", { body: { action: "report" } });
      if (cancelled || error || !data?.services) return;
      const list = (data.services as Svc[]).filter((s) => (RANK[s.color] ?? 0) > 0 && Number.isFinite(s.saturation_pct) && Number.isFinite(s.forecast_pct));
      list.sort((a, b) => (RANK[b.color] ?? 0) - (RANK[a.color] ?? 0));
      setWorst(list[0] ?? null);
    };
    load();
    const id = setInterval(load, 300_000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  if (!worst) return null;
  const sig = `${worst.service}|${worst.color}`;
  if (dismissed === sig) return null;
  const red = worst.color === "red";
  const dismiss = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    window.localStorage.setItem("tidy-capacity-dismissed", sig);
    setDismissed(sig);
  };

  return (
    <Link
      to="/admin/hiring-triggers"
      className={`admin-capacity-banner block px-4 py-2 text-sm font-semibold ${red ? "bg-rose-600 text-white" : "bg-amber-400 text-amber-950"}`}
      role="alert"
    >
      <span className="mx-auto flex max-w-5xl items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="flex-1">{worst.label}: {worst.saturation_pct}% now, {worst.forecast_pct}% in 26 days — {worst.next_action}</span>
        <button type="button" onClick={dismiss} aria-label="Dismiss capacity alert" className="rounded p-1 hover:bg-black/15">
          <X className="h-4 w-4" />
        </button>
      </span>
    </Link>
  );
}
