import { useEffect, useState } from 'react';
import { loadSupabase } from '@/lib/supabase-lazy';

/** Auth events take precedence over an older, asynchronous initial read. */
export function useMemberSession() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    let receivedEvent = false;
    let unsubscribe: (() => void) | null = null;
    loadSupabase().then((supabase) => {
      if (!active) return;
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        receivedEvent = true;
        if (active) setSignedIn(Boolean(session));
      });
      unsubscribe = () => data.subscription.unsubscribe();
      return supabase.auth.getSession().then(({ data }) => {
        if (active && !receivedEvent) setSignedIn(Boolean(data.session));
      });
    }).catch(() => { /* Unknown auth must not offer a redundant login. */ });
    return () => { active = false; unsubscribe?.(); };
  }, []);
  return signedIn;
}