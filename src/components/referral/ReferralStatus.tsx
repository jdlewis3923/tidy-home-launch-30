import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { REFERRAL_COPY, STAGES, STAGE_LABEL, friendLabel, referralProgress, type ReferralStage, type RewardLang } from "@/lib/referralRewards";

type Row = { first_name: string | null; last_initial: string | null; stage: ReferralStage; first_credited: boolean; months_credited: number; first_paid_at: string | null };
const usd = (cents: number) => `$${(cents / 100).toFixed(0)}`;

/** A member's referrals: where each neighbor stands (invited → reserved → member), credits earned and months still open. */
export default function ReferralStatus({ lang }: { lang: RewardLang }) {
  const es = lang === "es";
  const q = useQuery({
    queryKey: ["my-referrals"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_referrals" as never);
      if (error) throw error;
      return ((data ?? []) as unknown as Row[]).map((r) => ({ ...r, ...referralProgress({ firstCredited: r.first_credited, monthsCredited: r.months_credited, firstPaidAt: r.first_paid_at }) }));
    },
  });
  const rows = q.data ?? [];
  const total = rows.reduce((a, r) => a + r.earnedCents, 0);
  return (
    <div className="mt-6 text-left" data-testid="referral-status">
      <div className="flex items-baseline justify-between gap-3 border-t pt-5">
        <h3 className="text-sm font-bold text-foreground">{es ? "Tus referidos" : "Your referrals"}</h3>
        <p className="text-sm text-text-mid">{es ? "Créditos ganados:" : "Credits earned:"} <span className="font-semibold text-foreground" data-testid="referral-total">{usd(total)}</span></p>
      </div>
      {q.isLoading && <p className="mt-3 text-sm text-text-mid">{es ? "Cargando…" : "Loading…"}</p>}
      {q.isError && <p className="mt-3 text-sm text-text-mid">{es ? "No pudimos cargar tus referidos. Intenta de nuevo." : "We couldn't load your referrals. Try again."}</p>}
      {q.isSuccess && rows.length === 0 && <p className="mt-3 text-sm text-text-mid">{es ? "Aún no tienes referidos. Comparte tu enlace con un vecino." : "No referrals yet. Share your link with a neighbor."}</p>}
      <ul className="mt-3 space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="rounded-lg border bg-background p-3" data-testid="referral-row">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-foreground">{friendLabel(r.first_name, r.last_initial, lang)}</span>
              <span className="text-sm font-semibold text-foreground tabular-nums">{usd(r.earnedCents)}</span>
            </div>
            <ol className="mt-2 flex items-center gap-1.5 text-xs" aria-label={es ? "Estado" : "Status"}>
              {STAGES.map((s, n) => {
                const reached = STAGES.indexOf(r.stage) >= n;
                return (
                  <li key={s} className="flex items-center gap-1.5">
                    {n > 0 && <span aria-hidden="true" className="text-text-mid">→</span>}
                    <span aria-current={r.stage === s ? "step" : undefined} className={r.stage === s ? "rounded-full bg-primary px-2 py-0.5 font-semibold text-primary-foreground" : reached ? "font-medium text-foreground" : "text-text-mid"}>{STAGE_LABEL[s][lang]}</span>
                  </li>
                );
              })}
            </ol>
            <p className="mt-2 text-xs text-text-mid">
              {r.stage === "member"
                ? es ? `${r.monthsCredited} de 12 meses acreditados · quedan ${r.monthsLeft} ${r.monthsLeft === 1 ? "mes" : "meses"}` : `${r.monthsCredited} of 12 months credited · ${r.monthsLeft} ${r.monthsLeft === 1 ? "month" : "months"} left`
                : es ? "Tus créditos empiezan con su primer mes pagado." : "Your credits start with their first paid month."}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-text-mid">{REFERRAL_COPY.fine[lang]}</p>
    </div>
  );
}
