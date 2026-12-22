import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { coveredDayNames } from '@/lib/foundingReserve';

/** Weekdays a Pro covers for every chosen service in this ZIP (server lookup; weekday names only). Empty while unknown or uncovered. */
export function useBookingDays(zip: string, services: readonly string[], enabled = true) {
  const key = [...services].sort().join(',');
  const q = useQuery({
    queryKey: ['booking-days', zip, key],
    enabled: enabled && /^\d{5}$/.test(zip) && services.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('booking_days', { _zip: zip, _services: [...services] });
      if (error) throw error;
      return coveredDayNames((data ?? []) as number[]);
    },
  });
  return { days: q.data ?? [], loaded: q.isSuccess || q.isError, refetch: q.refetch };
}
