// Path to August: month-end targets (mirrored in public.path_targets) and the scoring rule.
export const FIXED_MONTHLY = 1100;
export const QUIT_RULE_PROFIT = 10000;
export const PATH_TARGETS = [
  { month: "2026-12", active: 6, profit: -200, quitRule: false },
  { month: "2027-01", active: 20, profit: 1400, quitRule: false },
  { month: "2027-02", active: 42, profit: -2000, quitRule: false },
  { month: "2027-03", active: 65, profit: 1100, quitRule: false },
  { month: "2027-04", active: 87, profit: 5100, quitRule: false },
  { month: "2027-05", active: 98, profit: 9600, quitRule: true },
  { month: "2027-06", active: 105, profit: 10500, quitRule: true },
  { month: "2027-07", active: 113, profit: 11500, quitRule: true },
] as const;

export function scoreMonth(i: { targetActive: number; targetProfit: number; actualActive: number; revenue: number; proPay: number; other: number; quitRule?: boolean }) {
  const profit = i.revenue - i.proPay - FIXED_MONTHLY - i.other;
  return {
    profit,
    activeGreen: i.actualActive >= i.targetActive,
    profitGreen: profit >= i.targetProfit,
    quitRuleMet: i.quitRule ? profit >= QUIT_RULE_PROFIT : null,
  };
}
