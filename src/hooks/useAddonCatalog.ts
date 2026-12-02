import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { CatalogAddon } from '@/lib/deep-clean';
export function useAddonCatalog() {
  return useQuery({ queryKey: ['addon_catalog', 'active'], staleTime: 60000, queryFn: async () => {
    const { data, error } = await supabase.functions.invoke('addon-catalog', { method: 'GET' });
    if (error) throw error;
    return ((data?.addons ?? []) as Omit<CatalogAddon, 'pro_pay_pct' | 'added_minutes'>[]).map(row => ({ ...row, pro_pay_pct: 0, added_minutes: null })) as CatalogAddon[];
  }});
}