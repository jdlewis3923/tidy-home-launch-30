/**
 * Internal devices (the owner's phone and laptop) are never counted.
 * The flag is a first-party marker kept in localStorage and a 400-day cookie;
 * either one restores the other. It is set by ?tidy_internal=1 (removed by =0)
 * and by any successful admin sign-in. index.html reads the same key before
 * Google Tag Manager loads, so a flagged device never loads it.
 */
export const INTERNAL_KEY = "tidy_internal";
export const INTERNAL_NOTICE = "This device is marked internal — not tracked";
const MAX_AGE = 400 * 24 * 60 * 60;

const cookieDomain = (): string => {
  try { return /(^|\.)jointidy\.co$/.test(window.location.hostname) ? "; Domain=.jointidy.co" : ""; } catch { return ""; }
};
const readCookie = (): boolean => { try { return /(?:^|; )tidy_internal=1(?:;|$)/.test(document.cookie); } catch { return false; } };
const readStore = (): boolean => { try { return window.localStorage.getItem(INTERNAL_KEY) === "1"; } catch { return false; } };
const writeCookie = (on: boolean) => {
  try { document.cookie = `${INTERNAL_KEY}=${on ? "1" : ""}; Max-Age=${on ? MAX_AGE : 0}; Path=/; SameSite=Lax${cookieDomain()}`; } catch { /* cookies blocked */ }
};

export function isInternalDevice(): boolean {
  if (typeof window === "undefined") return false;
  const store = readStore(), cookie = readCookie();
  if (!store && !cookie) return false;
  // Heal the missing half (cleared storage or an expired cookie) and renew the cookie's 400 days.
  if (!store) { try { window.localStorage.setItem(INTERNAL_KEY, "1"); } catch { /* storage blocked */ } }
  if (!cookie) writeCookie(true);
  return true;
}

export function setInternalDevice(on: boolean): void {
  if (typeof window === "undefined") return;
  try { if (on) window.localStorage.setItem(INTERNAL_KEY, "1"); else window.localStorage.removeItem(INTERNAL_KEY); } catch { /* storage blocked */ }
  writeCookie(on);
  (window as unknown as { __tidyInternal?: boolean }).__tidyInternal = on;
  // A pixel already loaded on this page stops sending from now on.
  if (on && typeof window.fbq === "function") window.fbq = (() => {}) as typeof window.fbq;
}

/** Reads ?tidy_internal=1|0. Returns what it did, or null when the link carries no instruction. */
export function applyInternalParam(search: string): "on" | "off" | null {
  let v: string | null = null;
  try { v = new URLSearchParams(search).get(INTERNAL_KEY); } catch { return null; }
  if (v !== "1" && v !== "0") return null;
  setInternalDevice(v === "1");
  return v === "1" ? "on" : "off";
}

/** Small self-contained notice; shown only on the owner's own devices. */
export function showInternalNotice(text: string = INTERNAL_NOTICE): void {
  if (typeof document === "undefined") return;
  document.getElementById("tidy-internal-notice")?.remove();
  const el = document.createElement("div");
  el.id = "tidy-internal-notice";
  el.setAttribute("role", "status");
  el.textContent = text;
  el.style.cssText = "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483000;background:#0f172a;color:#fff;font:600 13px/1.3 Inter,system-ui,sans-serif;padding:10px 16px;border-radius:999px;box-shadow:0 8px 24px rgba(15,23,42,.35);max-width:calc(100vw - 32px);text-align:center";
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), 6000);
}
