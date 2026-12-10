import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { trustItems, type TrustItem } from "@/lib/trustMarquee";

/** The admin-edited trust strip items; defaults while loading or if the list cannot be read. */
export function useTrustMarquee() {
  const q = useQuery({
    queryKey: ["trust-marquee"], staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("trust_marquee").select("id, label_en, label_es, sort_order, is_active").eq("is_active", true).order("sort_order");
      if (error) throw error;
      return data as TrustItem[];
    },
  });
  return trustItems(q.data);
}
