import { renderLifecycleEmail } from '../_shared/lifecycle-email.ts';
import { unfilledTokens } from '../_shared/customer-message-guard.ts';
import { referralEmailShare } from '../_shared/referral-email-share.ts';
import { tidyEmailShell } from '../_shared/email-brand.ts';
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
  const [{data:templates,error:te},{data:rules,error:re},{data:sequences,error:se},{data:zaps,error:ze}] = await Promise.all([
    admin.from('lifecycle_templates').select('*').order('key').limit(300),
    admin.from('lifecycle_event_rules').select('*').order('event'),
    admin.from('lifecycle_sequences').select('*').eq('active',true).order('delay_minutes'),
    admin.from('zap_cutover').select('zap_id,name,zap_state,events,app_stage').eq('zap_state','ON').order('name')]);
  if(te||re||se||ze) return jsonResponse({error:'preview_inventory_unavailable'},503);
  const tokens={first:'Maria',reason:'Requested schedule adjustment',plan:'House cleaning + lawn care',link:'https://jointidy.co/account',pay_link:'https://jointidy.co/billing',referral_code:CODE,referral_link:`https://jointidy.co/r/${CODE}`,review_link:'https://jointidy.co/#reviews',rating_link:'https://jointidy.co/account',zip:'33156',zip_name:'Pinecrest',founding_number:'7',founding_line:'Your founding rate is locked for life. ',price_month:'$221',amount:'$10',date:'January 21, 2027',deadline:'January 10',visit_date:'Thursday, January 21',service_date:'Thursday, January 21',time_window:'9–11 AM',pro_name:'Alex',eta:'20 minutes',service:'house cleaning',size:'Standard',sqft:'3,500',spots_left:'22',wait_position:'3',addon_name:'Inside refrigerator',booking_link:'https://jointidy.co/account',credit_label:'Ana R. · month 3 of 12 · $10'};
  const fill=(s:string,tk:Record<string,string>)=>s.replace(/\{(\w+)\}/g,(m,k)=>tk[k]??m);
  const all=(templates??[]).flatMap(t=>['en','es'].map(lang=>{
    const tk={...tokens,...(lang==='es'?{service:'limpieza de casa',plan:'Limpieza de casa + cuidado de la grama',visit_date:'jueves 21 de enero',service_date:'jueves 21 de enero',founding_line:'Tu tarifa fundadora está asegurada de por vida. '}: {})};
    const body=lang==='es'?t.body_es:t.body_en, subject=(lang==='es'?t.subject_es:t.subject_en)??'';
    const r=(rules??[]).filter(r=>(r.templates??[]).includes(t.key)|| (sequences??[]).some(s=>s.template_key===t.key && r.stage===s.stage));
    return {key:t.key,channel:t.channel,lang,active:t.active,live:r.some(r=>r.live),hold:r.map(r=>r.hold_reason).filter(Boolean).join('; '),events:r.map(r=>r.event),subject:fill(subject,tk),body:fill(body??'',tk),html:t.channel==='email'?renderLifecycleEmail({rawBody:body??'',rawSubject:subject,tokens:tk,templateKey:t.key,lang:lang as 'en'|'es'}).html:null,unfilled:unfilledTokens(fill((body??'')+subject,tk))};
  }));
  const photo=(lang:'en'|'es')=>({subject:lang==='es'?'Tu reporte con fotos está listo':'Your photo report is ready',html:tidyEmailShell({member:true,heading:lang==='es'?'Visita completa':'Visit complete',lang,bodyHtml:`<p>${lang==='es'?'Tu Pro de Tidy terminó. Las fotos están en tu cuenta.':'Your Tidy Pro has finished. The photos are in your account.'}</p>`+referralEmailShare(CODE,lang),artTopic:'visit complete'})});
  const journey=(rules??[]).map(r=>({event:r.event,live:r.live,hold:r.hold_reason,templates:r.templates,stage:r.stage,sequences:(sequences??[]).filter(s=>s.stage===r.stage).map(s=>({template:s.template_key,channel:s.channel,minutes:s.delay_minutes})),sender:'lifecycle-tick'}));
  return jsonResponse({ ok: true, inventory:all, photo:{en:photo('en'),es:photo('es')},journey,zaps,checks:{no_send:true,unfilled:all.filter(t=>t.active&&t.unfilled.length).map(t=>t.key+':'+t.lang)}, live: { nextdoor_referral: await nextdoorOn(admin), recommend_ask: await recommendOn(admin) }, code: CODE, en: out('en'), es: out('es') });
});
