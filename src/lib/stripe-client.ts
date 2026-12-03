/**
 * Tidy — Stripe.js loader.
 *
 * The server's STRIPE_MODE decides the environment; the browser loads the
 * publishable key for that same mode (both keys are public and belong to
 * account acct_1SPZXpD7AxvAjJGv). Lazily loaded only at the payment step.
 */
import type { Stripe } from '@stripe/stripe-js';

type Mode = 'test' | 'live';
const KEYS: Record<Mode, string | undefined> = {
  test: import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined,
  live: (import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY_LIVE as string | undefined)
    || 'pk_live_51SPZXpD7AxvAjJGvTbxtytdsJLsMhTvQJmA3CFuvNJFjHdtkMu9yn7qaJ8BXxvXSCh2C9bnKMcCVPt38TyQ9U5UJ00lbVnqeL0',
};
const MODE_KEY = 'tidy_stripe_mode';
const cache: Partial<Record<Mode, Promise<Stripe | null>>> = {};

function valid(mode: Mode): string | null {
  const k = KEYS[mode];
  return k && k.startsWith(`pk_${mode}_`) ? k : null;
}

/** The mode the server last reported (remembered across the 3-D Secure redirect). */
function rememberedMode(): Mode {
  try { const m = sessionStorage.getItem(MODE_KEY); if (m === 'test' || m === 'live') return m; } catch { /* ignore */ }
  return valid('live') ? 'live' : 'test';
}

export function rememberStripeMode(mode: string | null | undefined) {
  if (mode !== 'test' && mode !== 'live') return;
  try { sessionStorage.setItem(MODE_KEY, mode); } catch { /* ignore */ }
}

/** 'test' | 'live' | null — the mode the browser would use right now. */
export function publishableKeyMode(): Mode | null {
  const m = rememberedMode();
  return valid(m) ? m : null;
}

/** True when the browser has no publishable key for the server's mode. */
export function stripeModeMismatch(serverMode: string | null | undefined): boolean {
  if (serverMode !== 'test' && serverMode !== 'live') return false;
  return !valid(serverMode);
}

export function getStripe(mode?: string | null): Promise<Stripe | null> | null {
  const m: Mode = mode === 'test' || mode === 'live' ? mode : rememberedMode();
  const key = valid(m);
  if (!key) return null;
  const existing = cache[m];
  if (existing) return existing;
  // The pure entry never injects Stripe.js just because a plan module imports us.
  const loading = import('@stripe/stripe-js/pure').then(({ loadStripe }) => loadStripe(key));
  cache[m] = loading;
  return loading;
}

export function isEmbeddedCheckoutAvailable(): boolean {
  return !!(valid('live') || valid('test'));
}
