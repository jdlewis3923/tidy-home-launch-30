import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'GET') return reply({ error: 'method_not_allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return reply({ error: 'catalog_unavailable' }, 503);
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  // Only customer-facing active rows. Never return pay, staffing, or private fields.
  const { data, error } = await admin.from('addon_catalog')
    .select('addon_key,display_name,display_name_es,description_en,description_es,price_cents,services,gift_eligible,estate_bundle_only,size_prices,lookup_key')
    .eq('is_active', true).order('sort_order');
  if (error) { console.error('[addon-catalog]', error.message); return reply({ error: 'catalog_unavailable' }, 503); }
  return reply({ addons: data ?? [] });
});