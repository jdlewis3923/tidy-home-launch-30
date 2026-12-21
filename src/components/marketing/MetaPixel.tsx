// Tidy — Client-side Meta Pixel bootstrap.
//
// Fetches the captured pixel ID from /functions/v1/meta-pixel-id (no auth,
// 5-min CDN cache) as soon as the app mounts, injects the standard fbq
// snippet once the browser is idle (1.5 s at most, never the old 8 s wait
// that lost every short visit), then fires PageView on every route change
// and ViewContent on /founding. Events go through lib/metaPixel, which
// queues them until the pixel is ready. Reservation Lead is mirrored
// server-side by track-conversion with the same event id.
//
// Designed to no-op gracefully when the OAuth flow hasn't been completed
// yet (pixel id missing or BLOCKED_*) — never throws, never blocks render.

import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { metaReady, metaTrack } from '@/lib/metaPixel';
import { applyInternalParam, isInternalDevice } from '@/lib/internalDevice';

const PIXEL_ENDPOINT = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/meta-pixel-id`;

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & { callMethod?: unknown; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };
    _fbq?: unknown;
  }
}

let bootstrapped = false;
let bootstrapPromise: Promise<string | null> | null = null;

async function loadPixelId(): Promise<string | null> {
  if (bootstrapPromise) return bootstrapPromise;
  bootstrapPromise = (async () => {
    try {
      const res = await fetch(PIXEL_ENDPOINT, { method: 'GET' });
      if (!res.ok) return null;
      const json = (await res.json()) as { pixel_id?: string | null };
      const id = json?.pixel_id;
      if (!id || typeof id !== 'string' || /^BLOCKED/i.test(id)) return null;
      return id;
    } catch {
      return null;
    }
  })();
  return bootstrapPromise;
}

function injectFbqSnippet(pixelId: string): void {
  if (bootstrapped) return;
  bootstrapped = true;
  // Standard Meta Pixel base code, ported to TS.
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const w = window as any;
  if (w.fbq) return;
  const n: any = function (...args: unknown[]) {
    n.callMethod ? n.callMethod.apply(n, args) : n.queue.push(args);
  };
  if (!w._fbq) w._fbq = n;
  n.push = n;
  n.loaded = true;
  n.version = '2.0';
  n.queue = [];
  w.fbq = n;
  const t = document.createElement('script');
  t.async = true;
  t.src = 'https://connect.facebook.net/en_US/fbevents.js';
  const s = document.getElementsByTagName('script')[0];
  s.parentNode?.insertBefore(t, s);
  /* eslint-enable @typescript-eslint/no-explicit-any */
  window.fbq?.('init', pixelId);
  metaReady();
}

function whenIdle(run: () => void): void {
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 1500 });
  else window.setTimeout(run, 1);
}

/**
 * Mount once at the top of the React tree, inside the router.
 */
export function MetaPixel(): null {
  const { pathname } = useLocation();

  useEffect(() => {
    let cancelled = false;
    // Owner devices never load the pixel (the link param is read here too, in case this effect runs first).
    applyInternalParam(window.location.search);
    if (isInternalDevice()) return;
    loadPixelId().then((id) => {
      if (cancelled || !id || isInternalDevice()) return;
      whenIdle(() => injectFbqSnippet(id));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    metaTrack('PageView');
    if (pathname === '/founding' || pathname.startsWith('/founding/')) {
      metaTrack('ViewContent', { content_name: 'Founding membership', content_category: 'founding' });
    }
  }, [pathname]);

  return null;
}
