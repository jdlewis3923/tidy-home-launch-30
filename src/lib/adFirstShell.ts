/** Browser side of the instant ad first screen painted by index.html (markup and rules: lib/adFirstScreen). */
import { AD_NO_SPLASH, AD_SHELL_ID } from "./adFirstScreen";

type AdWindow = { __tidyAdZip?: string; __tidyAdZipAt?: number; __tidyAdShown?: number; __tidyAdOther?: boolean };
/** A ZIP tapped on the instant screen before the page mounted (read once). */
export function takeStaticAdPick(): { zip: string; waitedMs: number } | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as AdWindow;
  const zip = w.__tidyAdZip;
  if (!zip || !/^\d{5}$/.test(zip)) return null;
  w.__tidyAdZip = undefined;
  return { zip, waitedMs: Math.max(0, Math.round(performance.now() - (w.__tidyAdZipAt ?? performance.now()))) };
}
export const staticAdShownMs = () => (typeof window === "undefined" ? null : (window as unknown as AdWindow).__tidyAdShown ?? null);
export const staticAdOtherTapped = () => typeof window !== "undefined" && !!(window as unknown as AdWindow).__tidyAdOther;
/** The page (or the closed-site screen) has mounted: drop the instant screen and let loaders show again. */
export function clearFoundingShell() {
  if (typeof document === "undefined") return;
  document.getElementById(AD_SHELL_ID)?.remove();
  document.documentElement.classList.remove(AD_NO_SPLASH);
}
