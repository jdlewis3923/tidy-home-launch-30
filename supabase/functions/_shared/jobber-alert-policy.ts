const QUIET_ADMIN_ACTIONS = new Set(['inspect_connecteam', 'seed_checklists', 'refresh_notes']);

/** Test, audit and read-only admin diagnostics log errors without notifying the owner. */
export function shouldAlertJobberAction(action: unknown): boolean {
  const name = String(action ?? '');
  return !/^(audit_|test_)/.test(name) && !QUIET_ADMIN_ACTIONS.has(name);
}
