/**
 * The single place a service worker is ever registered.
 *
 * Refuses in dev, inside an iframe, in any Lovable preview host, and when
 * ?sw=off is present — and unregisters any stale worker in those cases, so a
 * Pro's schedule can never be served from a stale cache.
 */
const PRO_SW_URL = "/push-sw.js";
const HOME_SW_URL = "/home-sw.js";
const LEGACY_SW_URL = "/sw.js";

function refused(): boolean {
  if (!import.meta.env.PROD) return true;
  if (typeof window === "undefined") return true;
  if (window.self !== window.top) return true;
  const host = window.location.hostname.toLowerCase();
  if ((host.endsWith('.lovable.app') || host.endsWith('.gpt-eng.com') || host.endsWith('.gptengineer.run')) &&
      /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(host.split('.')[0])) return true;
  if (/^project--.+-dev\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host)) return true;
  if (host === "lovableproject.com" || host.endsWith(".lovableproject.com")) return true;
  if (host === "lovableproject-dev.com" || host.endsWith(".lovableproject-dev.com")) return true;
  if (host === "beta.lovable.dev" || host.endsWith(".beta.lovable.dev")) return true;
  if (new URLSearchParams(window.location.search).has("sw")) {
    return new URLSearchParams(window.location.search).get("sw") === "off";
  }
  return false;
}

async function unregisterMatching(scriptUrls: string[]) {
  if (!("serviceWorker" in navigator)) return;
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.allSettled(
    regs
      .filter((r) => {
        const script = r.active?.scriptURL ?? r.installing?.scriptURL ?? "";
        return scriptUrls.some((url) => script.endsWith(url));
      })
      .map((r) => r.unregister()),
  );
}

export async function registerServiceWorker(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  if (refused()) {
    await unregisterMatching([LEGACY_SW_URL, HOME_SW_URL]);
    return;
  }
  try {
    // Replace old app workers at their original paths, including root-scoped
    // installations. Unregistering first would leave their cached pages behind.
    const registrations = await navigator.serviceWorker.getRegistrations();
    for (const registration of registrations) {
      const script = [registration.active, registration.waiting, registration.installing]
        .map(worker => worker?.scriptURL)
        .find(url => url && [LEGACY_SW_URL, HOME_SW_URL].some(path => new URL(url).pathname === path));
      if (!script) continue;
      const cleanup = await navigator.serviceWorker.register(script, { scope: registration.scope, updateViaCache: 'none' });
      await cleanup.update();
    }
    if (window.location.pathname === "/dashboard" || window.location.pathname.startsWith("/dashboard/")) {
      return;
    }
    if (window.location.pathname.startsWith("/pro/")) {
      await navigator.serviceWorker.register(PRO_SW_URL, { scope: "/pro/" });
    }
  } catch {
    // Offline support is best-effort; the app works without it.
  }
}
