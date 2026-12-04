/** Loads the backend client on demand so it stays out of the startup script. */
let clientPromise: Promise<typeof import("@/integrations/supabase/client")["supabase"]> | null = null;
export function loadSupabase() {
  if (!clientPromise) {
    // The auth SDK removes an implicit recovery hash during initialization,
    // before the lazy reset screen mounts. Bind its marker to that exact session.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const recoveryToken = hash.get('type') === 'recovery' ? hash.get('access_token') : null;
    clientPromise = import("@/integrations/supabase/client").then(async (m) => {
      if (recoveryToken) {
        const { data, error } = await m.supabase.auth.getSession();
        if (!error && data.session?.access_token === recoveryToken) {
          sessionStorage.setItem('tidy_recovery_session', data.session.user.id);
        }
      }
      return m.supabase;
    });
  }
  return clientPromise;
}
