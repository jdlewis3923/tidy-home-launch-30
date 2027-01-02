import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { FALLBACK, toMap, availKey, type AvailabilityMap, type Availability } from "../../supabase/functions/_shared/service-availability";

/**
 * Service availability (owner rule, Jan 1 2027): the single source of truth for Home, Lawn and Car —
 * booking, quotes and availability wording, promotions, ads eligibility, dashboard and scheduling.
 * Until the read resolves, the site behaves exactly as today (booking open, quotes on).
 */
export function useServiceAvailability(): { map: AvailabilityMap; loaded: boolean; of: (service: string) => Availability } {
  const q = useQuery({
    queryKey: ["service_availability"],
    staleTime: 60_000,
    queryFn: async () => {
      // deno-lint-ignore no-explicit-any
      const { data, error } = await (supabase.rpc as any)("get_service_availability");
      if (error) throw error;
      return toMap(data);
    },
  });
  const map = q.data ?? FALLBACK;
  return { map, loaded: q.isSuccess || q.isError, of: (service: string) => map[availKey(service) ?? "cleaning"] };
}
