// Admin-only, read-only: renders the Nextdoor referral emails and texts with sample data for /admin/referral-previews.
// Sends nothing, writes nothing, reads no customer record.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { foundingConfirmEmail } from '../_shared/reservation-emails.ts';
import { reservationScopeRows } from '../_shared/reservation-email-v2.ts';
import { loadLaunchConfig } from '../_shared/launch-config.ts';
import { nextdoorOn, recommendOn, recommendAskEmail, recommendSms } from '../_shared/nextdoor-ask.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CODE = 'TIDY-SAMPLE';
const sample = (lang: 'en' | 'es') => ({
  first_name: 'Maria', lang, founding: true, monthly_cents: 22100, custom_quote: false, preferred_day: 'Wednesday', preferred_time: 'morning', zip: '33156', gift_addons: [],
  lines: [{ service: 'cleaning', size: 2, cadence: 'biweekly', monthly: 139 }, { service: 'lawn', size: 2, cadence: 'biweekly', monthly: 82 }],
});

Deno.serve(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
  const auth = await requireServiceOrAdmin(req);
  if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);
  const cfg = await loadLaunchConfig(admin);
  const rows = await reservationScopeRows(admin, ['cleaning', 'lawn']);
  const out = (lang: 'en' | 'es') => ({
    // deno-lint-ignore no-explicit-any
    confirm: foundingConfirmEmail(sample(lang) as any, cfg, rows, null, CODE, true),
    ask_email: recommendAskEmail(lang, 'Maria', CODE),
    ask_sms: recommendSms(lang, CODE),
  });
  return jsonResponse({ ok: true, live: { nextdoor_referral: await nextdoorOn(admin), recommend_ask: await recommendOn(admin) }, code: CODE, en: out('en'), es: out('es') });
});
