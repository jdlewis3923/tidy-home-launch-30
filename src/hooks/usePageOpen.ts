import { useCallback } from "react";
import { useSiteLive } from "@/hooks/useSiteLive";
import { useHasRoleState } from "@/hooks/useHasRole";
import { usePageVisibility, pageAllowed } from "@/lib/pageVisibility";

/** (pathname) => whether this visitor can open that page (admins see everything). */
export function usePageOpen(): (pathname: string) => boolean {
  const { isLive } = useSiteLive();
  const vis = usePageVisibility();
  const { hasRole: isAdmin } = useHasRoleState("admin");
  return useCallback(
    (pathname: string) => isAdmin || pageAllowed(pathname, isLive, vis.data, vis.isError),
    [isAdmin, isLive, vis.data, vis.isError],
  );
}
