/** UI password bypass applies only to the same email; provisioning verifies the authenticated user separately. */
export function sameCheckoutEmail(authenticatedEmail: string | null | undefined, checkoutEmail: string): boolean {
  const signedIn = authenticatedEmail?.trim().toLowerCase();
  return !!signedIn && signedIn === checkoutEmail.trim().toLowerCase();
}