/**
 * /founding first screen (P2). Owner, Dec 22: "just run B" — every visitor gets the price-forward
 * screen ("b"); no split. ?fv=a still shows the previous screen for comparison. index.html sets the
 * same value before the instant first screen paints.
 */
export const FOUNDING_PRICE_TEST = false; // no 50/50 split
export const FOUNDING_DEFAULT_ARM = "b" as const;
export type FoundingArm = "a" | "b";
export function foundingVariant(): FoundingArm {
  if (typeof window === "undefined") return "a";
  const w = window as unknown as { __tidyFV?: string };
  if (w.__tidyFV === "a" || w.__tidyFV === "b") return w.__tidyFV;
  let arm: FoundingArm = FOUNDING_DEFAULT_ARM;
  try {
    const forced = new URLSearchParams(location.search).get("fv");
    arm = forced === "a" || forced === "b" ? forced : FOUNDING_DEFAULT_ARM;
    sessionStorage.setItem("tidy.fv", arm);
  } catch { /* private mode: default arm */ }
  w.__tidyFV = arm;
  return arm;
}
