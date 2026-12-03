// Which Stripe environment the app is transacting in.
//
// The publishable key on the site and the secret key on the server MUST be the
// same mode — a pk_test front end with an sk_live back end cannot complete a
// payment at all. STRIPE_MODE picks the pair; it defaults to live so nothing
// silently drops into test on its own.
//
//   STRIPE_MODE unset or "live"  -> STRIPE_SECRET_KEY
//   STRIPE_MODE = "test"         -> STRIPE_TEST_SECRET_KEY

export type StripeMode = "live" | "test";

export function stripeMode(): StripeMode {
  return (Deno.env.get("STRIPE_MODE") ?? "live").toLowerCase() === "test" ? "test" : "live";
}

/**
 * Isolated agent test accounts (agent-test+<id>@example.com, a reserved domain
 * no member can own) always transact in Stripe TEST mode, so checkout can be
 * proven end to end while every other account keeps the server-wide mode.
 */
export function isIsolatedTestAccount(email: string | null | undefined): boolean {
  return /^agent-test\+[a-z0-9-]+@example\.com$/i.test(String(email ?? "").trim());
}

/** The mode for one signed-in account; decided only on the server. */
export function stripeModeFor(email: string | null | undefined): StripeMode {
  return isIsolatedTestAccount(email) ? "test" : stripeMode();
}

/** The secret key for the active mode, or null when it isn't configured. */
export function stripeSecretKey(): string | null {
  return stripeSecretKeyFor(stripeMode());
}

export function stripeSecretKeyFor(mode: StripeMode): string | null {
  const key = mode === "test"
    ? Deno.env.get("STRIPE_TEST_SECRET_KEY")
    : Deno.env.get("STRIPE_SECRET_KEY");
  return key && key.length > 0 ? key : null;
}

/**
 * Non-null when the configured secret key is from the OTHER environment than
 * STRIPE_MODE says — e.g. STRIPE_MODE=live with an sk_test_ key. Callers should
 * refuse to transact rather than create a charge in the wrong environment.
 */
export function stripeModeConflict(): string | null {
  return stripeModeConflictFor(stripeMode());
}

export function stripeModeConflictFor(mode: StripeMode): string | null {
  const key = stripeSecretKeyFor(mode);
  if (!key) return null;
  // Restricted keys (rk_) are valid secret keys too.
  const keyMode = /^(sk|rk)_test_/.test(key) ? "test" : /^(sk|rk)_live_/.test(key) ? "live" : null;
  if (!keyMode) return "STRIPE secret key is not a recognizable sk_/rk_ test or live key";
  if (keyMode !== mode) {
    return `STRIPE_MODE is "${mode}" but the configured secret key is a ${keyMode}-mode key`;
  }
  return null;
}


/** Key for one member's own Stripe objects; a failed account read keeps the server-wide mode. */
// deno-lint-ignore no-explicit-any
export async function stripeSecretKeyForUser(admin: any, userId: string | null | undefined): Promise<string | null> {
  if (!userId) return stripeSecretKey();
  try {
    const { data } = await admin.auth.admin.getUserById(userId);
    return stripeSecretKeyFor(stripeModeFor(data?.user?.email));
  } catch {
    return stripeSecretKey();
  }
}
