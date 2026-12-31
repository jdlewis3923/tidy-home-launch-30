import '../_shared/http.ts';
// The "Unsubscribe from marketing emails" link in every lifecycle email (?c=<contact id>). One click, no sign-in.
// Service messages (visits, payments) are not affected.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { vendorFetch } from '../_shared/http.ts';

const say = (text: string, status = 200) => new Response(text, { status, headers: { ...corsHeaders, 'Content-Type': 'text/plain; charset=utf-8' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const id = new URL(req.url).searchParams.get('c') ?? '';
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return say('This link is not valid. Email hello@jointidy.co and we will help.', 400);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await db.from('contacts').update({ email_marketing: false }).eq('id', id).select('email, lang').maybeSingle();
  if (error) { console.error('[lifecycle-unsubscribe]', error.message); return say('Something went wrong. Email hello@jointidy.co and we will unsubscribe you.', 500); }
  // The other marketing senders ask Brevo, so the choice is recorded there too.
  const key = Deno.env.get('BREVO_API_KEY'), gateway = Deno.env.get('LOVABLE_API_KEY');
  if (data?.email && key && gateway) {
    const r = await vendorFetch('https://connector-gateway.lovable.dev/brevo/contacts', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${gateway}`, 'X-Connection-Api-Key': key }, body: JSON.stringify({ email: data.email, emailBlacklisted: true, updateEnabled: true }) }).catch((e) => { console.error('[lifecycle-unsubscribe] brevo', (e as Error).message); return null; });
    if (r && !r.ok) console.error('[lifecycle-unsubscribe] brevo', r.status);
  }
  return say(data?.lang === 'es' ? 'Listo. Ya no recibirás correos promocionales de Tidy. Seguirás recibiendo los avisos de tus visitas y pagos.' : 'Done. You will no longer get marketing emails from Tidy. You will still get messages about your visits and payments.');
});
