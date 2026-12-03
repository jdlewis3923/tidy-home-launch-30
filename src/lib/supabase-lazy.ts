/** Loads the backend client on demand so it stays out of the startup script. */
let clientPromise: Promise<typeof import("@/integrations/supabase/client")["supabase"]> | null = null;
export function loadSupabase() {
  clientPromise ??= import("@/integrations/supabase/client").then((m) => m.supabase);
  return clientPromise;
}
