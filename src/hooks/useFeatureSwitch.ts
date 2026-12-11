import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** True only once the owner's roadmap switch for this key is live; false while loading or on any error. */
export function useFeatureSwitch(key: string) {
  const q = useQuery({
    queryKey: ["feature-switch", key], staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("feature_enabled", { _key: key });
      if (error) throw error;
      return data === true;
    },
  });
  return q.data === true;
}
