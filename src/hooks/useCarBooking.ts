import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Owner switch CAR_BOOKING_ENABLED (app_settings.car_booking_enabled). Off until the read says on. */
export function useCarBooking(): boolean {
  const { data } = useQuery({
    queryKey: ["car_booking_enabled"],
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("value").eq("key", "car_booking_enabled").maybeSingle();
      return data?.value === true;
    },
  });
  return data === true;
}
