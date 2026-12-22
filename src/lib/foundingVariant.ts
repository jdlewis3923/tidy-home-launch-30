/**
 * /founding first-screen test (P2, owner-approved plan Dec 22). index.html assigns the arm once per
 * session (sessionStorage "tidy.fv") so the instant first screen and the page agree; ?fv=a|b forces one.
 * While FOUNDING_PRICE_TEST is false every visitor gets "a" (the current page) unless ?fv=b is in the link.
 */
export const FOUNDING_PRICE_TEST = false;
export type FoundingArm = "a" | "b";
export function foundingVariant(): FoundingArm {
  if (typeof window === "undefined") return "a";
  const w = window as unknown as { __tidyFV?: string };
  if (w.__tidyFV === "a" || w.__tidyFV === "b") return w.__tidyFV;
  let arm: FoundingArm = "a";
  try {
    const forced = new URLSearchParams(location.search).get("fv");
    const saved = sessionStorage.getItem("tidy.fv");
    arm = forced === "a" || forced === "b" ? forced : saved === "a" || saved === "b" ? saved : FOUNDING_PRICE_TEST && Math.random() < 0.5 ? "b" : "a";
    sessionStorage.setItem("tidy.fv", arm);
  } catch { /* private mode: stays "a" */ }
  w.__tidyFV = arm;
  return arm;
}
