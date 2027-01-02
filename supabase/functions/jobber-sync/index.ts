import { referralEmailShare } from '../_shared/referral-email-share.ts';
import { loadAvailability, availKey } from '../_shared/service-availability.ts';
import { renderV3 } from '../_shared/email-v3-kinds.ts';
import '../_shared/http.ts';
import { withCronCompletion } from '../_shared/cron-completion.ts';
import { isCronAuthorized } from '../_shared/cron-auth.ts';
import { memberMovePolicy, miamiDate } from '../_shared/member-move-policy.ts';
import { teamBaseCents } from '../_shared/pro-pay-rules.ts';
import { auditMemberChanges, cleanupMemberChangeAudit } from '../_shared/member-change-audit.ts';
import { deleteQueuedFixtureShift, memberChangeAcceptanceStatus, startMemberChangeAcceptance, tickMemberChangeAcceptance } from '../_shared/member-change-queue.ts';
// jobber-sync — Jobber is the schedule of record; Connecteam is the Pro app.
//
// actions:
//   sync_subscription {subscription_id}  member plan → Jobber client/property + one recurring job per service line
//   backfill                              every real active plan with a client but no jobs
//   reconcile {days?}                     Jobber visits (next N days) → jobber_visits mirror → Connecteam shifts
//   sync_visit {jobber_visit_id}          one visit (webhook path)
//   poll_reports                          Connecteam Visit Report → complete visit, photos, pay line, customer email, alerts
//   register_webhooks                     VISIT_CREATE/UPDATE/DESTROY + JOB_UPDATE → jobber-webhook
//   test_e2e                              throwaway "ZZ Sync Test" client/job → shift for Justin → cleanup
//   introspect {types} / gql {query}      admin diagnostics
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { admin, gql, log } from '../_shared/jobber.ts';
import { createShift, updateShift, deleteShift, getShift, listSubmissions, ConnecteamMissingKey, CT_OWNER_USER_ID, CT_VISIT_REPORT_FORM_ID, CT_SCHEDULER_ID, ct, type ShiftInput } from '../_shared/connecteam.ts';
import { buildVisitShiftNotes, seedProChecklists } from '../_shared/member-service-profiles.ts';
import { shouldAlertJobberAction } from '../_shared/jobber-alert-policy.ts';
import { withConnecteamCaller, connecteamQuota } from '../_shared/connecteam.ts';
import { gapPassed, isConnecteamQuotaError, jobberActionPriority, quotaDecision, shouldPollReports } from '../_shared/connecteam-budget.ts';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { tidyEmailShell } from '../_shared/email-brand.ts';
import { parseCarWashKey, pickPro, carRrule, carStartDate, type PoolPro } from '../_shared/jobber-rules.ts';
import { stripeSecretKeyForUser } from '../_shared/stripe-mode.ts';
import { CLEANING_PER_VISIT, PER_VISIT_PRICES } from '../_shared/pricing-canon.ts';
import { reviewRequestCopy, tappedGoogle } from '../_shared/review-request.ts';
import { memberPhotoSeconds } from '../_shared/visit-photo-access.ts';
import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import {memberJobNotes} from '../_shared/member-job-notes.ts';
import {jobberVisitRemoved} from '../_shared/jobber-removed.ts';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const SITE_FN = `${Deno.env.get('SUPABASE_URL')}/functions/v1/jobber-webhook`;
const EXCLUDED_EMAIL = /^(qa\..*@tidytestmail\.com|jdlewis3923@gmail\.com)$/i;
const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] ?? c));

// ---------- alerts ----------
async function alert(db: SupabaseClient, key: string, title: string, body: string, tier: 'digest' | 'urgent' = 'digest', extra: Record<string, unknown> = {}) {
  if (extra.is_test === true) return;
  const subscriptionId = extra.subscription_id ?? key.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
  if (typeof subscriptionId === 'string') {
    const {data:subscription}=await db.from('subscriptions').select('is_test').eq('id',subscriptionId).maybeSingle();
    if (subscription?.is_test === true) return;
  }
  await db.from('admin_alerts').upsert({
    dedupe_key: key, alert_type: 'jobber_connecteam_sync', title: title.slice(0, 200), body: body.slice(0, 3000),
    level: tier === 'urgent' ? 'critical' : 'warning', tier, context: extra,
  } as any, { onConflict: 'dedupe_key', ignoreDuplicates: true }).then(() => {}, () => {});
}

// ---------- catalog ----------
let catalog: Map<string, { id: string; price: number }> | null = null;
async function loadCatalog(db: SupabaseClient) {
  if (catalog) return catalog;
  const d = await gql(db, `{products(first:200){nodes{id name defaultUnitCost}}}`);
  catalog = new Map(d.products.nodes.map((n: any) => [n.name.trim(), { id: n.id, price: Number(n.defaultUnitCost) }]));
  return catalog;
}
const sizeWord = (service: string, n: number) => (service === 'cleaning' && n === 4 ? 'Estate' : service === 'cleaning' && n === 5 ? 'Estate Plus' : `Size ${Math.min(Math.max(n || 1, 1), 3)}`);

interface JobSpec { key: string; title: string; service: string; size: number; items: { name: string; qty: number; price?: number }[]; rrule: string; }

 // Per-visit member price for the cadence (Jobber is informational; Stripe bills).
export function visitPrice(service: 'cleaning' | 'lawn', size: number, cadence: string): number | undefined {
  const c = (['weekly', 'biweekly', 'monthly'].includes(cadence) ? cadence : 'monthly') as 'weekly' | 'biweekly' | 'monthly';
  return service === 'cleaning' ? CLEANING_PER_VISIT[Math.min(Math.max(size || 1, 1), 5) as 1]?.[c] : PER_VISIT_PRICES.lawn[Math.min(Math.max(size || 1, 1), 3) as 1]?.[c];
}
const DAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function buildSpecs(sub: any, start: Date, carGroup: 0 | 1 = 0): JobSpec[] {
  const lines: any[] = Array.isArray(sub.plan_lines) && sub.plan_lines.length ? sub.plan_lines
    : (sub.services ?? []).map((s: string) => ({ service: s, size_tier: sub.sizes_json?.[s] ?? sub.size_tier ?? sub.size ?? 1, cadence: sub.cadence ?? sub.frequency ?? 'monthly' }));
  const wd = DAY[start.getUTCDay()];
  const freq = (c: string) => c === 'weekly' ? 'FREQ=WEEKLY;INTERVAL=1' : c === 'biweekly' ? 'FREQ=WEEKLY;INTERVAL=2' : `FREQ=MONTHLY;BYDAY=${Math.min(Math.ceil(start.getUTCDate() / 7), 4)}${wd}`;
  const specs: JobSpec[] = [];
  for (const l of lines) {
    const size = Number(l.size_tier ?? 1);
    if (l.service === 'cleaning') {
      const n = `House Cleaning — ${sizeWord('cleaning', size)}`;
      specs.push({ key: 'cleaning', title: n, service: 'cleaning', size, items: [{ name: n, qty: 1, price: visitPrice('cleaning', size, l.cadence) }], rrule: freq(l.cadence) });
    } else if (l.service === 'lawn') {
      const n = `Lawn Care — ${sizeWord('lawn', size)}`;
      specs.push({ key: 'lawn', title: n, service: 'lawn', size, items: [{ name: n, qty: 1, price: visitPrice('lawn', size, l.cadence) }], rrule: freq(l.cadence) });
    } else if (l.service === 'detailing') {
      const s = sizeWord('detailing', size);
      // Shine Wash (the only car plan, Dec 21 2026): two maintenance washes a month. A Full Detail is a
      // one-time order placed as its own car job (car_detail_orders), never a recurring visit.
      specs.push({ key: 'detailing_wash', title: `Shine Wash — ${s}`, service: 'detailing', size,
        items: [{ name: `Shine Wash — ${s}`, qty: 1 }, { name: `Maintenance Wash — ${s}`, qty: 1 }],
        rrule: carRrule(2, carGroup) });
    }
  }
  if (sub.car_wash_key) {
    const cw = parseCarWashKey(sub.car_wash_key);
    const two = cw.washes === 2;
    const s = sizeWord('detailing', cw.size);
    const n = `Car Wash Add-On — ${two ? '2 washes' : '1 wash'} — ${s}`;
    specs.push({ key: 'car_wash', title: n, service: 'detailing', size: Number(s.slice(-1)) || 2, items: [{ name: n, qty: 1 }], rrule: carRrule(two ? 2 : 1, carGroup) });
  }
  return specs;
}
const sig = (s: JobSpec) => `${s.rrule}|${s.items.map((i) => `${i.name}:${i.price ?? 'catalog'}`).join(',')}`;

// ---------- member → Jobber ----------
async function memberContext(db: SupabaseClient, sub: any) {
  const [{ data: prof }, { data: u }] = await Promise.all([
    db.from('profiles').select('*').eq('user_id', sub.user_id).maybeSingle(),
    db.auth.admin.getUserById(sub.user_id),
  ]);
  const { data: legacyVisit } = await db.from('visits').select('visit_date, time_window, scheduled_start')
    .eq('subscription_id', sub.id).gte('visit_date', new Date().toISOString().slice(0, 10)).order('visit_date').limit(1).maybeSingle();
  const {data:mirrorVisit}=await db.from('jobber_visits').select('start_at,raw').eq('subscription_id',sub.id).is('deleted_at',null).neq('status','complete').gte('start_at',new Date().toISOString()).order('start_at').limit(1).maybeSingle();
  const firstVisit=mirrorVisit?{visit_date:mirrorVisit.start_at.slice(0,10),time_window:(mirrorVisit.raw as any)?.instructions?.match(/Arrival window:\s*([^\n]+)/)?.[1]}:Object.keys(sub.jobber_job_ids??{}).length?null:legacyVisit;
  const [{data:home},{data:car},{data:preferred}]=await Promise.all([db.from('home_notes').select('*').eq('user_id',sub.user_id).maybeSingle(),db.from('car_wash_profiles').select('*').eq('subscription_id',sub.id).maybeSingle(),sub.preferred_pro_id?db.from('profiles').select('first_name,last_name').eq('user_id',sub.preferred_pro_id).maybeSingle():Promise.resolve({data:null})]);
  return { prof: prof as any, email: u?.user?.email ?? '', firstVisit: firstVisit as any,home,car,preferred:[preferred?.first_name,preferred?.last_name].filter(Boolean).join(' ') };
}

function windowFrom(text: string | null | undefined) {
  const m = String(text ?? '').match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  const to24 = (h: number, ap?: string) => (ap ? (ap.toLowerCase() === 'pm' && h < 12 ? h + 12 : ap.toLowerCase() === 'am' && h === 12 ? 0 : h) : h < 7 ? h + 12 : h);
  if (!m) return { start: '09:00:00', minutes: 180, label: String(text || '9 AM – 12 PM') };
  const sh = to24(+m[1], m[3] ?? m[6]); const eh = to24(+m[4], m[6]);
  const minutes = Math.max(60, (eh * 60 + +(m[5] ?? 0)) - (sh * 60 + +(m[2] ?? 0)));
  return { start: `${String(sh).padStart(2, '0')}:${m[2] ?? '00'}:00`, minutes, label: m[0] };
}

export function phoneEdit(phones: { id: string; number: string; primary?: boolean }[], want: string | null | undefined) {
  if (!want) return {};
  const digits = (x: string) => String(x).replace(/\D/g, '').slice(-10);
  if (phones.some((p) => digits(p.number) === digits(want))) return {};
  const primary = phones.find((p) => p.primary) ?? phones[0];
  return primary ? { phonesToEdit: [{ id: primary.id, number: want }] } : { phonesToAdd: [{ number: want, primary: true, description: 'MOBILE', smsAllowed: false }] };
}
async function ensureClient(db: SupabaseClient, sub: any, prof: any, email: string): Promise<{ clientId: string; propertyId: string }> {
  const addr = { street1: prof?.address_line1 ?? '', street2: prof?.address_line2 ?? '', city: prof?.city ?? 'Miami', province: 'FL', postalCode: prof?.zip ?? '', country: 'US' };
  let clientId = sub.jobber_client_id as string | null;
  if (!clientId) {
    const d = await gql(db, `mutation($i:ClientCreateInput!){clientCreate(input:$i){client{id properties{id}} userErrors{message path}}}`, { i: {
      firstName: prof?.first_name ?? '', lastName: prof?.last_name ?? '',
      emails: email ? [{ address: email, primary: true, description: 'MAIN' }] : [],
      phones: prof?.phone ? [{ number: prof.phone, primary: true, description: 'MOBILE', smsAllowed: false }] : [],
      receivesReminders: false, receivesFollowUps: false, receivesReviewRequests: false,
      properties: addr.street1 ? [{ address: addr }] : [],
    } });
    clientId = d.clientCreate.client.id;
    await db.from('subscriptions').update({ jobber_client_id: clientId }).eq('id', sub.id);
    const pid = d.clientCreate.client.properties?.[0]?.id;
    if (pid) return { clientId: clientId, propertyId: pid };
  }
  const c = await gql(db, `query($id:EncodedId!){client(id:$id){phones{id number primary} properties{id address{street1 postalCode}}}}`, { id: clientId });
  if(!clientId)throw new Error('Jobber client missing');
  await gql(db,`mutation($c:EncodedId!,$i:ClientEditInput!){clientEdit(clientId:$c,input:$i){client{id} userErrors{message path}}}`,{c:clientId,i:{firstName:prof?.first_name??'',lastName:prof?.last_name??'',receivesReminders:false,receivesFollowUps:false,receivesReviewRequests:false,...phoneEdit(c.client?.phones??[],prof?.phone)}});
  const props = c.client?.properties ?? [];
  const firstJob=Object.values(sub.jobber_job_ids??{})[0] as any;
  const oldProperty=firstJob?.job_id?await gql(db,`query($id:EncodedId!){job(id:$id){property{id}}}`,{id:firstJob.job_id}):null;
  const match = props.find((p:any)=>p.id===oldProperty?.job?.property?.id)??props.find((p: any) => (p.address?.street1 ?? '').trim().toLowerCase() === addr.street1.trim().toLowerCase()) ?? (props.length===1?props[0]:null);
  if (match) {await gql(db,`mutation($p:EncodedId!,$i:PropertyEditInput!){propertyEdit(propertyId:$p,input:$i){property{id} userErrors{message path}}}`,{p:match.id,i:{address:addr}});return { clientId, propertyId: match.id };}
  if (!addr.street1) throw new Error('member has no service address');
  const p = await gql(db, `mutation($c:EncodedId!,$i:PropertyCreateInput!){propertyCreate(clientId:$c,input:$i){properties{id} userErrors{message path}}}`, { c: clientId, i: { properties: [{ address: addr }] } });
  return { clientId: clientId, propertyId: p.propertyCreate.properties[0].id };
}

async function closeJob(db: SupabaseClient, jobId: string, skipConnecteam = false) {
  await gql(db, `mutation($j:EncodedId!,$i:JobCloseInput!){jobClose(jobId:$j,input:$i){job{id jobStatus} userErrors{message path}}}`,
    { j: jobId, i: { modifyIncompleteVisitsBy: 'COMPLETE_PAST_DESTROY_FUTURE' } });
  const { data: future, error } = await db.from('jobber_visits').select('jobber_visit_id').eq('jobber_job_id', jobId).neq('status', 'complete').gte('start_at', new Date().toISOString());
  if (error) throw error;
  for (const v of future ?? []) await removeVisit(db, v.jobber_visit_id, skipConnecteam);
}

export async function createJob(db: SupabaseClient, propertyId: string, spec: JobSpec, startDate: string, win: { start: string; minutes: number; label: string }, instructions: string) {
  const cat = await loadCatalog(db);
  const items = [] as any[]; const missing: string[] = [];
  for (const it of spec.items) {
    const p = cat.get(it.name);
    if (!p) { missing.push(it.name); continue; }
    items.push({ name: it.name, productOrServiceId: p.id, unitPrice: it.price ?? p.price, quantity: it.qty, saveToProductsAndServices: false });
  }
  if (missing.length) throw new Error(`catalog_mismatch: no Jobber product named ${missing.map((m) => `"${m}"`).join(', ')}`);
  const end = new Date(`${startDate}T${win.start}`); end.setUTCMinutes(end.getUTCMinutes() + win.minutes);
  const d = await gql(db, `mutation($i:JobCreateAttributes!){jobCreate(input:$i){job{id jobNumber} userErrors{message path}}}`, { i: {
    propertyId, title: spec.title, instructions,
    invoicing: { invoicingType: 'VISIT_BASED', invoicingSchedule: 'NEVER' },
    timeframe: { startAt: startDate, durationUnits: 'YEARS', durationValue: 1 },
    scheduling: { createVisits: true, notifyTeam: false, startTime: win.start, endTime: end.toISOString().slice(11, 19), recurrence: `RRULE:${spec.rrule}` },
    arrivalWindow: { durationInMinutes: win.minutes },
    lineItems: items,
  } });
  return d.jobCreate.job.id as string;
}

// Profile edits also reach the Stripe customer (name, email, phone, service address). Returns an error string or null.
async function pushStripeCustomer(db: SupabaseClient, sub: any, p: any, email: string): Promise<string | null> {
  try {
    const key = await stripeSecretKeyForUser(db, sub.user_id); if (!key) return 'stripe customer: no key';
    p = p ?? {};
    const f = new URLSearchParams({ name: [p.first_name, p.last_name].filter(Boolean).join(' '), ...(email ? { email } : {}), ...(p.phone ? { phone: p.phone } : {}),
      'address[line1]': p.address_line1 ?? '', 'address[line2]': p.address_line2 ?? '', 'address[city]': p.city ?? '', 'address[state]': 'FL', 'address[postal_code]': p.zip ?? '', 'address[country]': 'US' });
    const r = await fetch(`https://api.stripe.com/v1/customers/${sub.stripe_customer_id}`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: f });
    return r.ok ? null : `stripe customer: ${r.status} ${(await r.text()).slice(0, 200)}`;
  } catch (e) { return `stripe customer: ${(e as Error).message}`; }
}
async function auditProfile(db: SupabaseClient, subId: string) {
  const { data: sub } = await db.from('subscriptions').select('*').eq('id', subId).eq('is_test', true).maybeSingle();
  if (!sub) throw new Error('test subscription not found');
  const { data: u } = await db.auth.admin.getUserById(sub.user_id); const email = u?.user?.email ?? '';
  if (!/^agent-test\+/.test(email)) throw new Error('not an isolated test account');
  const p1 = { first_name: 'ZZ Sync', last_name: 'Profile', phone: '+13055550101', address_line1: '9999 SW Test Ln', city: 'Miami', zip: '33156' };
  const p2 = { ...p1, last_name: 'Profile Edited', phone: '+13055550102', address_line1: '9997 SW Test Ln', zip: '33183' };
  const out: any = {};
  const first = await ensureClient(db, { ...sub, jobber_client_id: null }, p1, email); out.client_id = first.clientId;
  try {
    const { data: s2 } = await db.from('subscriptions').select('*').eq('id', subId).single();
    await ensureClient(db, s2, p2, email);
    const c = await gql(db, `query($id:EncodedId!){client(id:$id){firstName lastName phones{number} emails{address} properties{address{street1 postalCode}}}}`, { id: first.clientId });
    out.jobber = c.client; out.jobber_ok = c.client.lastName === 'Profile Edited' && c.client.properties.some((x: any) => x.address.street1 === '9997 SW Test Ln' && x.address.postalCode === '33183');
    out.stripe_error = await pushStripeCustomer(db, sub, p2, email);
    const key = await stripeSecretKeyForUser(db, sub.user_id);
    const r = await (await fetch(`https://api.stripe.com/v1/customers/${sub.stripe_customer_id}`, { headers: { Authorization: `Bearer ${key}` } })).json();
    out.stripe = { livemode: r.livemode, name: r.name, phone: r.phone, line1: r.address?.line1, zip: r.address?.postal_code };
    out.stripe_ok = r.livemode === false && r.name === 'ZZ Sync Profile Edited' && r.phone === '+13055550102' && r.address?.postal_code === '33183';
  } finally {
    await gql(db, `mutation($c:EncodedId!){clientArchive(clientId:$c){client{id} userErrors{message}}}`, { c: first.clientId }).catch(() => {});
    await db.from('subscriptions').update({ jobber_client_id: null }).eq('id', subId); out.cleaned = true;
  }
  return out;
}

async function jobVisits(db: SupabaseClient, jobId: string): Promise<any[]> {
  const visits:any[]=[];let after:string|null=null;
  for(let page=0;page<20;page++){
    const d=await gql(db,`query($id:EncodedId!,$a:String){job(id:$id){visits(first:8,after:$a){nodes{${VISIT_FIELDS}} pageInfo{hasNextPage endCursor}}}}`,{id:jobId,a:after});
    visits.push(...d.job.visits.nodes);if(!d.job.visits.pageInfo.hasNextPage)return visits;after=d.job.visits.pageInfo.endCursor;
  }
  throw new Error('job_visit_pagination_limit');
}

/** Update job and all future visit lines in place; gifts and reschedules retain their IDs. */
async function resizeJob(db: SupabaseClient, jobId: string, spec: JobSpec) {
  const cat = await loadCatalog(db);
  const job = (await gql(db, `query($id:EncodedId!){job(id:$id){lineItems(first:20){nodes{id name}}}}`, { id: jobId })).job;
  const visits = await jobVisits(db,jobId);
  const base = (job.lineItems.nodes ?? []).filter((l:any) => !l.name.startsWith('Add-on:'));
  if (base.length !== spec.items.length) throw new Error('size change: unexpected job lines');
  const lines = spec.items.map((it, i) => {
    const product = cat.get(it.name); if (!product) throw new Error(`catalog_missing:${it.name}`);
    return { lineItemId: base[i].id, name: it.name, quantity: it.qty, unitPrice: it.price ?? product.price };
  });
  await gql(db, `mutation($j:EncodedId!,$i:JobEditLineItemsInput!){jobEditLineItems(jobId:$j,input:$i){userErrors{message}}}`, { j: jobId, i: { lineItems: lines } });
  await gql(db, `mutation($j:EncodedId!,$i:JobEditInput!){jobEdit(jobId:$j,input:$i){userErrors{message}}}`, { j: jobId, i: { title: spec.title } });
  for (const visit of visits) {
    if (visit.isComplete || Date.parse(visit.startAt) < Date.now()) continue;
    const vb = visit.lineItems.nodes.filter((l:any) => !l.name.startsWith('Add-on:'));
    if (vb.length !== lines.length) throw new Error(`size change: unexpected visit lines:${visit.id}`);
    await gql(db, `mutation($v:EncodedId!,$i:VisitEditLineItemsInput!){visitEditLineItems(visitId:$v,input:$i){userErrors{message}}}`, { v: visit.id, i: { lineItems: lines.map((l,i) => ({ ...l, lineItemId: vb[i].id })) } });
  }
}

async function syncSubscription(db: SupabaseClient, subId: string, opts: { allowTest?: boolean; skipConnecteam?: boolean } = {}) {
  const token=crypto.randomUUID();let claimed=false;
  for(let i=0;i<30;i++){
    const r=await db.rpc('claim_subscription_sync',{_subscription:subId,_token:token});if(r.error)throw r.error;
    if(r.data===true){claimed=true;break;}await new Promise(resolve=>setTimeout(resolve,1000));
  }
  if(!claimed)return {errors:['sync_in_progress_retry'],pending:true};
  try{return await syncSubscriptionUnlocked(db,subId,opts);}finally{await db.rpc('release_subscription_sync',{_subscription:subId,_token:token});}
}
async function syncSubscriptionUnlocked(db: SupabaseClient, subId: string, opts: { allowTest?: boolean; skipConnecteam?: boolean } = {}) {
  if (opts.skipConnecteam && !opts.allowTest) throw new Error('connecteam_skip_requires_test');
  const { data: sub } = await db.from('subscriptions').select('*').eq('id', subId).maybeSingle();
  if (!sub) return { skipped: 'not_found' };
  const ctx = await memberContext(db, sub);
  if (opts.allowTest && (!sub.is_test || !/^agent-test\+[a-z0-9-]+@example\.com$/i.test(ctx.email))) throw new Error('isolated_test_required');
  if (!opts.allowTest && (sub.is_test || EXCLUDED_EMAIL.test(ctx.email))) {
    await log(db, 'skipped_test', 'success', 'sync_subscription skipped: ' + (sub.is_test ? 'test subscription' : 'owner account'), { subscription_id: sub.id });
    return { skipped: 'test_or_owner' };
  }
  if (sub.payment_schedule_hold && sub.stripe_subscription_id) {
    const key = await stripeSecretKeyForUser(db, sub.user_id); if (!key) throw new Error('stripe_not_configured');
    const stripe = new Stripe(key, { apiVersion: '2024-12-18.acacia', httpClient: Stripe.createFetchHttpClient() });
    const current = await stripe.subscriptions.retrieve(sub.stripe_subscription_id);
    const behavior = current.pause_collection?.behavior === 'mark_uncollectible' ? 'mark_uncollectible' : 'void';
    await stripe.subscriptions.update(sub.stripe_subscription_id, { pause_collection: { behavior }, metadata: { tidy_payment_hold: '1' } });
  } else if (sub.stripe_subscription_id && sub.schedule_resume_on) {
    const key = await stripeSecretKeyForUser(db, sub.user_id); if (!key) throw new Error('stripe_not_configured');
    const stripe = new Stripe(key, { apiVersion: '2024-12-18.acacia', httpClient: Stripe.createFetchHttpClient() });
    const current = await stripe.subscriptions.retrieve(sub.stripe_subscription_id);
    if (current.metadata.tidy_payment_hold === '1') await stripe.subscriptions.update(sub.stripe_subscription_id, { pause_collection: '', metadata: { tidy_payment_hold: '' } });
  }
  const jobs: Record<string, any> = (sub.jobber_job_ids && typeof sub.jobber_job_ids === 'object' && !Array.isArray(sub.jobber_job_ids)) ? { ...sub.jobber_job_ids } : {};
  const active = sub.status === 'active' && !sub.pause_collection && !(sub.paused_until && new Date(sub.paused_until) > new Date());
  const errors: string[] = [];
  if (!active) {
    for (const [k, v] of Object.entries(jobs)) {
      try { await closeJob(db, (v as any).job_id ?? v, opts.skipConnecteam === true); delete jobs[k]; } catch (e) { errors.push(`${k}: ${(e as Error).message}`); }
    }
    await db.from('subscriptions').update({ jobber_job_ids: jobs }).eq('id', sub.id);
    await log(db, 'sync_subscription', errors.length ? 'error' : 'success', errors.join('; ') || `closed jobs (${sub.status})`, { subscription_id: sub.id });
    if (errors.length) await alert(db, `jobber_close_fail:${sub.id}`, 'Jobber job could not be closed', errors.join('\n'), 'digest', { subscription_id: sub.id });
    return { closed: true, errors };
  }
  const { clientId, propertyId } = await ensureClient(db, sub, ctx.prof, ctx.email);
  if (sub.stripe_customer_id) { const e = await pushStripeCustomer(db, sub, ctx.prof, ctx.email); if (e) errors.push(e); }
  const { data: launch } = await db.from('launch_config').select('first_visit_date').eq('scope',sub.services?.includes('lawn') ? 'lawn' : sub.services?.includes('cleaning') ? 'cleaning' : 'car').maybeSingle();
  const requestedStart = sub.schedule_resume_on ?? ctx.firstVisit?.visit_date ?? sub.next_billing_date ?? launch?.first_visit_date ?? new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const startDate = launch?.first_visit_date && requestedStart < launch.first_visit_date ? launch.first_visit_date : requestedStart;
  const win = windowFrom(ctx.firstVisit?.time_window ?? ctx.prof?.preferred_time);
  // Car jobs: Saturdays only, never before the car care start date, alternating Saturday groups by sign-up order.
  const hasCarLine = (sub.services ?? []).includes('detailing') || !!sub.car_wash_key || (Array.isArray(sub.plan_lines) && sub.plan_lines.some((l: any) => l.service === 'detailing'));
  let carGroup: 0 | 1 = 0; let carStart = startDate;
  if (hasCarLine) {
    const [{ data: carCfg }, { count: carBefore }] = await Promise.all([
      db.from('launch_config').select('first_visit_date').eq('scope', 'car').maybeSingle(),
      db.from('subscriptions').select('id', { count: 'exact', head: true }).eq('is_test', false).lt('created_at', sub.created_at ?? new Date().toISOString()).or('car_wash_key.not.is.null,services.cs.{detailing}'),
    ]);
    carGroup = ((carBefore ?? 0) % 2) as 0 | 1;
    carStart = carStartDate(startDate, carCfg?.first_visit_date ?? null);
  }
  const specs = buildSpecs(sub, new Date(`${startDate}T12:00:00Z`), carGroup);
  const wanted = new Set(specs.map((s) => s.key));
  for (const [k, v] of Object.entries(jobs)) {
    const spec = specs.find((s) => s.key === k);
    if (!spec || String((v as any).sig ?? '').split('|')[0] !== spec.rrule) {
      try { await closeJob(db, (v as any).job_id ?? v, opts.skipConnecteam === true); delete jobs[k]; } catch (e) { errors.push(`close ${k}: ${(e as Error).message}`); }
    }
  }
  // Owner rule (Jan 1 2027): no NEW recurring job for a service whose scheduling is off in service_availability.
  // Existing jobs are kept and edited as before; nothing already scheduled is removed.
  const availability = await loadAvailability();
  for (const spec of specs) {
    const k = availKey(spec.service);
    if (!jobs[spec.key] && k && !availability[k].scheduling) { errors.push(`held ${spec.key}: scheduling is off for ${k} (service_availability)`); continue; }
    const notes=memberJobNotes(spec.service,ctx.prof,sub,ctx.home,ctx.car,ctx.preferred,win.label);
    if (jobs[spec.key]) {
      try { if (jobs[spec.key].sig !== sig(spec)) { await resizeJob(db, jobs[spec.key].job_id, spec); jobs[spec.key] = { ...jobs[spec.key], sig: sig(spec), size: spec.size }; }  await gql(db, `mutation($j:EncodedId!,$i:JobEditInput!){jobEdit(jobId:$j,input:$i){job{id} userErrors{message path}}}`, { j: jobs[spec.key].job_id, i: { instructions: notes } }); } catch (e) { errors.push(`edit ${spec.key}: ${(e as Error).message}`); }
      continue;
    }
    try { jobs[spec.key] = { job_id: await createJob(db, propertyId, spec, spec.service === 'detailing' ? carStart : startDate, win, notes), sig: sig(spec), service: spec.service, size: spec.size }; }
    catch (e) { errors.push(`${spec.key}: ${(e as Error).message}`); }
  }
  void wanted;
  await db.from('subscriptions').update({ jobber_job_ids: jobs, jobber_client_id: clientId }).eq('id', sub.id);
  await log(db, 'create_job', errors.length ? 'error' : 'success', errors.join('; ') || `jobs: ${Object.keys(jobs).join(',')}`, { subscription_id: sub.id, jobs });
  if (errors.length) await alert(db, `jobber_sync_fail:${sub.id}:${new Date().toISOString().slice(0, 10)}`, `Jobber sync failed for a member plan`, errors.join('\n'), 'digest', { subscription_id: sub.id });
  for (const entry of Object.values(jobs)) {
    try {
      const upcoming = await jobVisits(db,entry.job_id);
      for (const v of upcoming) if (!v.isComplete && Date.parse(v.startAt) >= Date.now() && Date.parse(v.startAt) < Date.now() + 45*86400000) await upsertVisit(db,v,await proMap(db),opts.allowTest ? CT_OWNER_USER_ID : undefined,opts.allowTest,opts.skipConnecteam===true);
    } catch(e) { errors.push(`shift update: ${(e as Error).message}`); }
  }
  if(errors.length&&!sub.is_test)await alert(db,`member_shift_sync:${sub.id}`,'Member details could not reach upcoming shifts',errors.join('\n'),'digest');
  return { client_id: clientId, property_id: propertyId, jobs, errors };
}

// ---------- Jobber visits → mirror → Connecteam ----------
const VISIT_FIELDS = `id title startAt endAt isComplete visitStatus instructions
  client{id firstName lastName emails{address}} property{address{street1 street2 city postalCode}}
  job{id title} lineItems(first:20){nodes{id name unitPrice totalPrice quantity}}`;

function serviceOf(names: string[]): { service: string; size: number; kind: string } {
  const n = names.join(' | ');
  const size = n.includes('Estate Plus') ? 5 : n.includes('Estate') ? 4 : Number(n.match(/Size (\d)/)?.[1] ?? 1);
  if (n.startsWith('House Cleaning') || n.includes('House Cleaning') || n.includes('Deep Clean')) return { service: 'cleaning', size, kind: n.includes('Deep Clean') ? 'deep_clean' : 'standard' };
  if (n.includes('Lawn Care')) return { service: 'lawn', size, kind: 'standard' };
  if (n.includes('Full Detail')) return { service: 'detailing', size, kind: 'full_detail' };
  if (n.includes('Shine') || n.includes('Wash')) return { service: 'detailing', size, kind: 'maintenance' };
  return { service: 'unknown', size, kind: 'standard' };
}
const SERVICE_LABEL: Record<string, string> = { cleaning: 'House Cleaning', lawn: 'Lawn Care', detailing: 'Car Care', unknown: 'Visit' };

async function proMap(db: SupabaseClient): Promise<Map<string, PoolPro[]>> {
  const { data } = await db.from('jobber_service_pro_pool').select('service_line, connecteam_user_id, pro_name, priority').eq('active', true).order('priority');
  const m = new Map<string, PoolPro[]>();
  for (const r of (data ?? []) as any[]) { const l = m.get(r.service_line) ?? []; l.push({ ...r, connecteam_user_id: Number(r.connecteam_user_id) }); m.set(r.service_line, l); }
  return m;
}


// ---------- add-ons → Jobber visit line items (idempotent by attach row) ----------
export function addonLineName(a:{addon_name?:string|null;addon_key?:string|null;is_free?:boolean|null}){return `Add-on: ${a.addon_name||a.addon_key}${a.is_free?' (gift)':''}`;}
async function syncVisitAddons(db: SupabaseClient, jobberVisitId: string, items: any[]): Promise<string[]> {
  const { data: rows } = await db.from('addon_attaches').select('id,addon_key,addon_name,addon_price_cents,is_free,status,removed_at,jobber_line_item_id').eq('jobber_visit_id', jobberVisitId);
  if (!rows?.length) return [];
  const byId = new Map(items.map((i: any) => [i.id, i])); const byName = new Map(items.map((i: any) => [i.name, i]));
  const live: string[] = [];
  for (const a of rows) {
    const name = addonLineName(a); const gone = !!a.removed_at || a.status === 'removed' || a.status === 'failed';
    const existing = (a.jobber_line_item_id && byId.get(a.jobber_line_item_id)) || byName.get(name);
    if (gone) {
      if (existing) { await gql(db, `mutation($v:EncodedId!,$i:VisitDeleteLineItemsInput!){visitDeleteLineItems(visitId:$v,input:$i){userErrors{message}}}`, { v: jobberVisitId, i: { lineItemIds: [existing.id] } }); }
      if (a.jobber_line_item_id) await db.from('addon_attaches').update({ jobber_line_item_id: null }).eq('id', a.id);
      continue;
    }
    live.push(name + (a.is_free ? ' — $0' : ''));
    if (existing) { if (a.jobber_line_item_id !== existing.id) await db.from('addon_attaches').update({ jobber_line_item_id: existing.id }).eq('id', a.id); continue; }
    const price = a.is_free ? 0 : Number(a.addon_price_cents ?? 0) / 100;
    const d = await gql(db, `mutation($v:EncodedId!,$i:VisitCreateLineItemInput!){visitCreateLineItems(visitId:$v,input:$i){visit{lineItems(first:50){nodes{id name}}} userErrors{message}}}`, { v: jobberVisitId, i: { lineItems: [{ name, description: a.is_free ? 'Included gift, $0' : 'Member add-on', unitPrice: price, quantity: 1, saveToProductsAndServices: false }] } });
    const errs = d.visitCreateLineItems?.userErrors ?? []; if (errs.length) throw new Error('add-on line item: ' + errs.map((e: any) => e.message).join('; '));
    const created = (d.visitCreateLineItems?.visit?.lineItems?.nodes ?? []).find((n: any) => n.name === name);
    if (created) await db.from('addon_attaches').update({ jobber_line_item_id: created.id }).eq('id', a.id);
  }
  return live;
}

async function refreshMirroredShiftNotes(db: SupabaseClient, mirror: any, opts: { skipUnchanged?: boolean } = {}) {
  if (!mirror.connecteam_shift_id) return { skipped: 'no_shift' as const };
  const raw = mirror.raw ?? {};
  const win = windowFrom(String(raw.instructions ?? '').match(/Arrival window:\s*([^\n]+)/)?.[1]);
  const built = await buildVisitShiftNotes(db, mirror, { windowLabel: win.label });
  // Unchanged notes cost no Connecteam call: the shift already shows exactly this text.
  if (opts.skipUnchanged && mirror.shift_notes_text && built.text === mirror.shift_notes_text) {
    const at = new Date().toISOString();
    const { error } = await db.from('jobber_visits').update({ shift_notes_rendered_at: at, shift_notes_refresh_requested_at: null }).eq('id', mirror.id);
    if (error) throw error;
    return { unchanged: true as const, language: built.language };
  }
  const startTime = Math.floor(new Date(mirror.start_at).getTime() / 1000);
  const endTime = Math.floor(new Date(mirror.end_at ?? mirror.start_at).getTime() / 1000) || startTime + win.minutes * 60;
  const shift: ShiftInput = {
    title: mirror.title,
    address: built.model.address || mirror.address,
    startTime,
    endTime: Math.max(endTime, startTime + win.minutes * 60),
    assignedUserId: mirror.connecteam_user_id ? Number(mirror.connecteam_user_id) : null,
    notesHtml: built.html,
  };
  const shiftId = await updateShift(mirror.connecteam_shift_id, shift);
  if (shiftId !== mirror.connecteam_shift_id) { await db.from('jobber_visits').update({ connecteam_shift_id: shiftId }).eq('id', mirror.id); mirror.connecteam_shift_id = shiftId; }
  const renderedAt = new Date().toISOString();
  const { error } = await db.from('jobber_visits').update({ shift_notes_text: built.text, shift_notes_rendered_at: renderedAt, shift_notes_refresh_requested_at: null, updated_at: renderedAt }).eq('id', mirror.id);
  if (error) throw error;
  return { refreshed: true as const, language: built.language, notes: built.text };
}

async function refreshNotes(db: SupabaseClient, filter: { userId?: string; jobberVisitId?: string; connecteamUserId?: number; limit?: number } = {}) {
  let query = db.from('jobber_visits').select('*').is('deleted_at', null).neq('status', 'complete').not('connecteam_shift_id', 'is', null)
    .gte('start_at', new Date(Date.now() - 86400000).toISOString()).order('start_at').limit(100);
  if (filter.userId) query = query.eq('user_id', filter.userId);
  if (filter.jobberVisitId) query = query.eq('jobber_visit_id', filter.jobberVisitId);
  if (filter.connecteamUserId) query = query.eq('connecteam_user_id', filter.connecteamUserId);
  const { data, error } = await query;
  if (error) throw error;
  const now = Date.now();
  const due = (data ?? []).filter((visit: any) => {
    if (filter.userId || filter.jobberVisitId || filter.connecteamUserId) return true;
    if (visit.shift_notes_refresh_requested_at) return true;
    if (Date.parse(visit.start_at) > now + 25 * 3600000) return false;
    return !visit.shift_notes_rendered_at || Date.parse(visit.shift_notes_rendered_at) < now - 20 * 3600000;
  }).slice(0, filter.limit ?? 20);
  const results: any[] = [];
  const targeted = !!(filter.userId || filter.jobberVisitId || filter.connecteamUserId);
  for (const visit of due) {
    try { results.push({ id: visit.id, ...(await refreshMirroredShiftNotes(db, visit, { skipUnchanged: !targeted })) }); }
    catch (e) { results.push({ id: visit.id, is_test: visit.is_test, error: (e as Error).message }); }
  }
  return { checked: data?.length ?? 0, refreshed: results.filter((result) => result.refreshed).length, results };
}

async function upsertVisit(db: SupabaseClient, v: any, pros: Map<string, PoolPro[]>, overrideUser?: number, isTest = false, skipConnecteam = false) {
  const names = (v.lineItems?.nodes ?? []).map((x: any) => x.name).filter((n: string) => !String(n).startsWith('Add-on: '));
  const svc = serviceOf(names.length ? names : [v.job?.title ?? v.title ?? '']);
  const a = v.property?.address ?? {};
  const address = [a.street1, a.street2, a.city, 'FL', a.postalCode].filter(Boolean).join(', ');
  const first = v.client?.firstName ?? '';
  const title = `${SERVICE_LABEL[svc.service]} — ${first} ${a.street1 ?? ''}`.trim();
  const { data: subRow } = await db.from('subscriptions').select('id, user_id').eq('jobber_client_id', v.client?.id ?? '-').limit(1).maybeSingle();
  const { data: existing } = await db.from('jobber_visits').select('*').eq('jobber_visit_id', v.id).maybeSingle();
  // Throwaway "ZZ Sync …" clients are tests: always Justin's user, never a real Pro (webhooks race the test runner).
  if (/^ZZ Sync/i.test(v.client?.firstName ?? '') || existing?.is_test) { isTest = true; overrideUser = overrideUser ?? CT_OWNER_USER_ID; }
  let ctUser: number | null = overrideUser ?? null;
  if (!overrideUser && v.startAt) {
    const day0 = new Date(Date.parse(v.startAt) - 86400000).toISOString(), day1 = new Date(Date.parse(v.startAt) + 86400000).toISOString();
    const { data: busy } = await db.from('jobber_visits').select('connecteam_user_id, start_at, end_at').is('deleted_at', null)
      .not('connecteam_user_id', 'is', null).neq('jobber_visit_id', v.id).gte('start_at', day0).lte('start_at', day1);
    ctUser = pickPro(pros.get(svc.service) ?? [], (busy ?? []) as any, v.startAt, v.endAt ?? v.startAt, existing?.connecteam_user_id ? Number(existing.connecteam_user_id) : null);
  }
  const row: any = {
    jobber_visit_id: v.id, jobber_job_id: v.job?.id, subscription_id: subRow?.id ?? null, user_id: subRow?.user_id ?? null,
    service_line: svc.service, size_tier: svc.size, visit_kind: svc.kind, title, start_at: v.startAt, end_at: v.endAt ?? v.startAt,
    address, customer_first_name: first, raw: v, updated_at: new Date().toISOString(), deleted_at: null,
    is_test: isTest || existing?.is_test || false,
    ...(!existing?.completed_at ? { pro_pay_cents: teamBaseCents(svc.service,svc.size,svc.kind) } : {}),
  };
  if (v.isComplete && !existing?.completed_at) row.status = 'complete';
  const { data: saved, error } = await db.from('jobber_visits').upsert(row, { onConflict: 'jobber_visit_id' }).select('*').single();
  if (error) throw new Error(`mirror upsert: ${error.message}`);
  const { data: assigned, error: assignmentError } = await db.rpc('assign_jobber_visit_pro', { _visit: saved.id, _override: overrideUser ?? null });
  if (assignmentError) throw new Error(`Pro assignment: ${assignmentError.message}`);
  ctUser = assigned === null ? null : Number(assigned);
  saved.connecteam_user_id = ctUser;
  if (saved.status === 'complete' || !v.startAt) return { visit: saved, shift: 'skipped' };
  await syncVisitAddons(db, v.id, v.lineItems?.nodes ?? []);
  if (skipConnecteam) {
    if (!isTest) throw new Error('connecteam_skip_requires_test');
    return { visit: saved, shift: 'audit_skipped' };
  }
  const win = windowFrom(String(v.instructions ?? '').match(/Arrival window:\s*([^\n]+)/)?.[1]);
  const built = await buildVisitShiftNotes(db, { ...saved, raw: v, connecteam_user_id: ctUser }, { windowLabel: win.label });
  const shift: ShiftInput = {
    title, address: built.model.address || address,
    startTime: Math.floor(new Date(v.startAt).getTime() / 1000),
    endTime: Math.floor(new Date(v.endAt ?? v.startAt).getTime() / 1000) || Math.floor(new Date(v.startAt).getTime() / 1000) + win.minutes * 60,
    assignedUserId: ctUser,
    notesHtml: built.html,
  };
  if (shift.endTime <= shift.startTime) shift.endTime = shift.startTime + win.minutes * 60;
  if (saved.connecteam_shift_id) {
    const shiftId = await updateShift(saved.connecteam_shift_id, shift);
    if (shiftId !== saved.connecteam_shift_id) { await db.from('jobber_visits').update({ connecteam_shift_id: shiftId }).eq('id', saved.id); saved.connecteam_shift_id = shiftId; }
  }
  else {
    const id = await createShift(shift);
    await db.from('jobber_visits').update({ connecteam_shift_id: id }).eq('id', saved.id);
    saved.connecteam_shift_id = id;
    // A destroy webhook may have landed while the shift was being created.
    const { data: now } = await db.from('jobber_visits').select('deleted_at').eq('id', saved.id).single();
    if (now?.deleted_at) { await deleteShift(id); await db.from('jobber_visits').update({ connecteam_shift_id: null }).eq('id', saved.id); return { visit: saved, shift: 'removed' }; }
  }
  const renderedAt = new Date().toISOString();
  await db.from('jobber_visits').update({ shift_notes_text: built.text, shift_notes_rendered_at: renderedAt, shift_notes_refresh_requested_at: null, updated_at: renderedAt }).eq('id', saved.id);
  saved.shift_notes_text = built.text;
  saved.shift_notes_rendered_at = renderedAt;
  if (!ctUser && !isTest) await alert(db, `ct_open_shift:${v.id}`, `Open shift: no ${SERVICE_LABEL[svc.service]} Pro free`, `${title} on ${v.startAt} is an open shift in Connecteam — no ${svc.service} Pro in the list is free for that window. Add a Pro or move the visit.`, 'digest');
  return { visit: saved, shift: saved.connecteam_shift_id };
}

async function removeVisit(db: SupabaseClient, jobberVisitId: string, retainConnecteam = false) {
  const { data: m } = await db.from('jobber_visits').select('*').eq('jobber_visit_id', jobberVisitId).maybeSingle();
  if (!m) return false;
  if (m.deleted_at && !m.connecteam_shift_id) return false;
  if (retainConnecteam && !m.is_test) throw new Error('connecteam_skip_requires_test');
  if (m.connecteam_shift_id && !retainConnecteam) await deleteShift(m.connecteam_shift_id);
  await db.from('jobber_visits').update({ deleted_at: new Date().toISOString(), status: 'canceled', connecteam_shift_id: retainConnecteam ? m.connecteam_shift_id : null }).eq('id', m.id);
  return true;
}

async function reconcile(db: SupabaseClient, days = 21) {
  const from = new Date(); const to = new Date(Date.now() + days * 86400000);
  const pros = await proMap(db);
  const seen = new Set<string>(); let after: string | null = null; const errors: string[] = []; let synced = 0;
  for (let page = 0; page < 20; page++) {
    const d: any = await gql(db, `query($f:VisitFilterAttributes,$a:String){visits(first:50,after:$a,filter:$f){nodes{${VISIT_FIELDS}} pageInfo{hasNextPage endCursor}}}`,
      { f: { startAt: { after: from.toISOString(), before: to.toISOString() } }, a: after });
    for (const v of d.visits.nodes) {
      seen.add(v.id);
      // Test runners own their test shifts; webhooks/reconcile must not race them.
      if (/^ZZ Sync/i.test(v.client?.firstName ?? '')) continue;
      try { await upsertVisit(db, v, pros); synced++; } catch (e) { errors.push(`${v.id}: ${(e as Error).message}`); if (e instanceof ConnecteamMissingKey) break; }
    }
    if (!d.visits.pageInfo.hasNextPage) break; after = d.visits.pageInfo.endCursor;
  }
  const { data: mirror } = await db.from('jobber_visits').select('jobber_visit_id').is('deleted_at', null).neq('status', 'complete')
    .gte('start_at', from.toISOString()).lte('start_at', to.toISOString());
  let removed = 0;
  for (const m of mirror ?? []) if (!seen.has(m.jobber_visit_id)) { try { if (await removeVisit(db, m.jobber_visit_id)) removed++; } catch (e) { errors.push(`remove ${m.jobber_visit_id}: ${(e as Error).message}`); } }
  await log(db, 'reconcile', errors.length ? 'error' : 'success', errors.slice(0, 5).join('; ') || `synced ${synced}, removed ${removed}`);
  if (errors.length) await alert(db, `jobber_reconcile_fail:${new Date().toISOString().slice(0, 10)}`, 'Jobber → Connecteam sync had errors', errors.slice(0, 10).join('\n'), 'digest');
  return { synced, removed, errors };
}

async function syncAuditVisit(db: SupabaseClient, mirrorId: string) {
  const { data: mirror } = await db.from('jobber_visits').select('id,jobber_visit_id,subscription_id,is_test').eq('id', mirrorId).eq('is_test', true).single();
  if (!mirror?.subscription_id) throw new Error('isolated_visit_required');
  const { data: sub } = await db.from('subscriptions').select('user_id,is_test').eq('id', mirror.subscription_id).eq('is_test', true).single();
  const account = await db.auth.admin.getUserById(sub.user_id);
  if (!/^agent-test\+changes-[a-z0-9-]+@example\.com$/.test(account.data.user?.email ?? '')) throw new Error('isolated_account_required');
  const d: any = await gql(db, `query($id:EncodedId!){visit(id:$id){${VISIT_FIELDS}}}`, { id: mirror.jobber_visit_id });
  if (!d.visit) throw new Error('jobber_visit_missing');
  return await upsertVisit(db, d.visit, await proMap(db), CT_OWNER_USER_ID, true, false);
}

async function syncVisit(db: SupabaseClient, id: string) {
  let d:any;
  try{d=await gql(db, `query($id:EncodedId!){visit(id:$id){${VISIT_FIELDS}}}`, { id });}
  catch(e){if(!jobberVisitRemoved(e))throw e;const removed=await removeVisit(db,id);await log(db,'sync_visit','success','Removed visit no longer exists in Jobber',{jobber_visit_id:id});return {removed};}
  if (!d.visit) {const removed=await removeVisit(db,id);await log(db,'sync_visit','success','Removed visit no longer exists in Jobber',{jobber_visit_id:id});return {removed};}
  if (/^ZZ Sync/i.test(d.visit.client?.firstName ?? '')) return { skipped: 'test_runner_owned' };
  return await upsertVisit(db, d.visit, await proMap(db));
}

// ---------- Visit Report → close the loop ----------
const Q = { service: 'e1e393dc', customer: 'cb8b9d3b', before: '50f5908c', checklist: '4362411d', after: '21a07a18', locked: 'c061e4da', issues: '4566420b', issuePhotos: 'ae469575', nextNotes: Deno.env.get('CONNECTEAM_VISIT_NOTES_QUESTION_ID') ?? '', visitId: Deno.env.get('CONNECTEAM_VISIT_ID_QUESTION_ID') ?? '' };
function answer(sub: any, prefix: string) { return prefix ? (sub.answers ?? []).find((a: any) => String(a.questionId ?? '').startsWith(prefix)) : undefined; }
function answerNamed(sub: any, pattern: RegExp) {
  return (sub.answers ?? []).find((a: any) => pattern.test(String(a.question ?? a.questionText ?? a.title ?? a.label ?? '')));
}
const urlsIn = (a: any) => a ? [...JSON.stringify(a).matchAll(/https?:\/\/[^"\\\s]+/g)].map((m) => m[0]) : [];
function yesNo(a: any): boolean | null {
  if (!a) return null; const s = JSON.stringify(a);
  if (/"yesNoOptionId"\s*:\s*1|"(text|value|answer)"\s*:\s*"No"/i.test(s)) return false;
  if (/"yesNoOptionId"\s*:\s*0|"(text|value|answer)"\s*:\s*"Yes"/i.test(s)) return true;
  return null;
}
// Question ids for questions added in the Connecteam UI, resolved by title from the latest stored form read.
let reportIdCache: { nextNotes: string; issueFound: string } | null = null;
export function reportQuestionIdsFrom(questions: any[]): { nextNotes: string; issueFound: string } {
  const find = (re: RegExp) => String((questions ?? []).find((q: any) => re.test(String(q?.title ?? '')))?.questionId ?? '');
  return { nextNotes: find(/notes for next visit|notas para la pr[oó]xima visita/i), issueFound: find(/issue found|problema encontrado/i) };
}
async function reportQuestionIds(db: SupabaseClient) {
  if (reportIdCache) return reportIdCache;
  const { data } = await db.from('connecteam_readback').select('payload').eq('key', 'visit_report_form').order('created_at', { ascending: false }).limit(1).maybeSingle();
  const p: any = data?.payload ?? {};
  reportIdCache = reportQuestionIdsFrom(p.raw?.data?.questions ?? p.questions ?? []);
  return reportIdCache;
}
function textOf(a: any): string { if (!a) return ''; return String(a.value ?? a.text ?? a.answer ?? a.openEndedAnswer ?? '').trim(); }
const tokens = (s: string) => new Set(String(s).toLowerCase().match(/[a-z0-9]+/g) ?? []);

export function matchVisit(sub: any, candidates: any[]): any | null {
  const directId = textOf(answer(sub, Q.visitId)) || textOf(answerNamed(sub, /^(jobber )?visit id$/i));
  if (directId) {
    const direct = candidates.find((candidate) => candidate.jobber_visit_id === directId || candidate.id === directId);
    if (direct) return direct;
  }
  const user = Number(sub.submittingUserId ?? sub.userId);
  const ts = Number(sub.submissionTimestamp ?? sub.submittingTimestamp ?? sub.createdAt ?? 0) * 1000;
  const day = new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const said = tokens(textOf(answer(sub, Q.customer)));
  let best: any = null; let bestScore = 0;
  for (const c of candidates) {
    if (c.connecteam_user_id && Number(c.connecteam_user_id) !== user) continue;
    if (new Date(c.start_at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) !== day) continue;
    const addr = tokens(c.address ?? '');
    const num = String(c.address ?? '').match(/^\d+/)?.[0];
    let score = 1 + [...addr].filter((t) => said.has(t)).length + (num && said.has(num) ? 3 : 0);
    if (said.has(String(c.customer_first_name ?? '').toLowerCase())) score += 2;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return best;
}

function fridayAfter(d: Date) { const monday = new Date(d); monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); const fri = new Date(monday); fri.setUTCDate(monday.getUTCDate() + 11); return { week_start: monday.toISOString().slice(0, 10), payout_friday: fri.toISOString().slice(0, 10) }; }

const POLL_STATE_KEY = 'connecteam_poll_state';
async function pollReports(db: SupabaseClient, opts: { force?: boolean } = {}) {
  const since = Math.floor((Date.now() - 3 * 86400000) / 1000);
  // A report can only belong to a visit that has started. With none waiting, Connecteam is
  // checked a few times a day instead of every 20 minutes, so the daily calls stay free for visit days.
  const nowIso = new Date().toISOString();
  const { count: awaiting } = await db.from('jobber_visits').select('id', { count: 'exact', head: true }).is('deleted_at', null).is('report_submission_id', null)
    .gte('start_at', new Date(Date.now() - 4 * 86400000).toISOString()).lte('start_at', nowIso);
  const { data: pollRow } = await db.from('app_settings').select('value').eq('key', POLL_STATE_KEY).maybeSingle();
  const lastPolledAt = (pollRow?.value as any)?.last_polled_at ?? null;
  if (!opts.force && !shouldPollReports({ awaiting: awaiting ?? 0, lastPolledAt, now: Date.now() })) {
    const noteRefresh = await refreshNotes(db, { limit: 8 });
    return { skipped: 'no_visits_waiting', awaiting: 0, last_polled_at: lastPolledAt, shift_notes_refreshed: noteRefresh.refreshed };
  }
  // Daily calls spent: wait for the reset without calling, failing or alerting every run.
  const gate = quotaDecision(await connecteamQuota(), 'critical', Date.now());
  if (!gate.allow) {
    if (gapPassed((pollRow?.value as any)?.quota_logged_at, Date.now(), 6 * 3600000)) {
      await log(db, 'poll_reports', 'warning', `waiting for Connecteam daily reset ${gate.resetAt}; visits waiting ${awaiting ?? 0}`);
      await db.from('app_settings').upsert({ key: POLL_STATE_KEY, value: { ...((pollRow?.value as any) ?? {}), quota_logged_at: nowIso }, updated_at: nowIso } as any, { onConflict: 'key' });
    }
    if ((awaiting ?? 0) > 0) await alert(db, `connecteam_quota:${gate.resetAt.slice(0, 10)}`, 'Connecteam daily call limit reached', `Visit Reports for ${awaiting} visit(s) will be collected after the limit resets at ${gate.resetAt}. Nothing is lost.`, 'digest');
    return { skipped: 'connecteam_quota', awaiting: awaiting ?? 0, reset_at: gate.resetAt };
  }
  const subs = await listSubmissions(since);
  await db.from('app_settings').upsert({ key: POLL_STATE_KEY, value: { last_polled_at: nowIso }, updated_at: nowIso } as any, { onConflict: 'key' });
  const { data: open } = await db.from('jobber_visits').select('*').is('deleted_at', null).is('report_submission_id', null)
    .gte('start_at', new Date(Date.now() - 4 * 86400000).toISOString());
  const { data: done } = await db.from('jobber_visits').select('report_submission_id').not('report_submission_id', 'is', null);
  const used = new Set((done ?? []).map((r: any) => String(r.report_submission_id)));
  const pros = await proMap(db);
  let matched = 0; const unmatched: string[] = [];
  for (const s of subs) {
    const sid = String(s.formSubmissionId ?? s.submissionId ?? s.id);
    if (used.has(sid)) continue;
    const v = matchVisit(s, (open ?? []).filter((o: any) => !o.report_submission_id));
    if (!v) { unmatched.push(sid); continue; }
    v.report_submission_id = sid; matched++;
    await processReport(db, s, sid, v);
  }
  // No report 2h after the window ends → digest alert.
  const cutoff = new Date(Date.now() - 2 * 3600000).toISOString();
  const { data: late } = await db.from('jobber_visits').select('id, jobber_visit_id, title, end_at').is('deleted_at', null).is('report_submission_id', null)
    .is('no_report_alerted_at', null).eq('is_test', false).lt('end_at', cutoff).gte('end_at', new Date(Date.now() - 7 * 86400000).toISOString());
  for (const l of late ?? []) {
    await alert(db, `visit_no_report:${l.jobber_visit_id}`, `No Visit Report: ${l.title}`, `The window ended ${l.end_at} and no Tidy Visit Report has come in.`, 'digest');
    await db.from('jobber_visits').update({ no_report_alerted_at: new Date().toISOString() }).eq('id', l.id);
  }
  const noteRefresh = await refreshNotes(db, { limit: 8 });
  await log(db, 'poll_reports', 'success', `submissions ${subs.length}, matched ${matched}, unmatched ${unmatched.length}, late ${late?.length ?? 0}, shift notes refreshed ${noteRefresh.refreshed}`);
  if (unmatched.length) await alert(db, `visit_report_unmatched:${unmatched.sort().join(',').slice(0, 150)}`, 'Visit Report did not match a visit', `Submission ids: ${unmatched.join(', ')}`, 'digest');
  return { submissions: subs.length, matched, unmatched, late: late?.length ?? 0, shift_notes_refreshed: noteRefresh.refreshed, shift_note_errors: noteRefresh.results.filter((result) => result.error && !result.is_test) };
}

// Copy Connecteam report photos into Tidy storage so a Connecteam link expiry never loses them.
// Stored as "storage:<path>" in jobber_visits; readers sign them. Returns 30-day signed links for the email.
async function persistPhotos(db: SupabaseClient, mirrorId: string, kind: string, urls: string[], completedAt: string): Promise<{ stored: string[]; links: string[]; failed: number }> {
  const stored: string[] = []; const links: string[] = []; let failed = 0;
  const seconds = memberPhotoSeconds(completedAt, Date.now(), 30 * 86400);
  for (const [i, url] of urls.entries()) {
    if (url.startsWith('storage:')) { stored.push(url); continue; }
    try {
      const r = await fetch(url); if (!r.ok) throw new Error(String(r.status));
      const type = r.headers.get('content-type') ?? 'image/jpeg'; const ext = /png/.test(type) ? 'png' : /webp/.test(type) ? 'webp' : 'jpg';
      const path = `jobber/${mirrorId}/${kind}-${i + 1}.${ext}`;
      const { error } = await db.storage.from('visit-photos').upload(path, new Uint8Array(await r.arrayBuffer()), { contentType: type, upsert: true });
      if (error) throw error;
      stored.push(`storage:${path}`);
      if (seconds) {
        const { data } = await db.storage.from('visit-photos').createSignedUrl(path, seconds);
        if (data?.signedUrl) links.push(data.signedUrl);
      }
    } catch { failed++; stored.push(url); }
  }
  return { stored, links, failed };
}

async function processReport(db: SupabaseClient, s: any, sid: string, v: any, opts: { emailTo?: string } = {}) {
    const before = urlsIn(answer(s, Q.before)); const after = urlsIn(answer(s, Q.after)); const issuePhotos = urlsIn(answer(s, Q.issuePhotos));
    const checklist = yesNo(answer(s, Q.checklist)); const locked = yesNo(answer(s, Q.locked)); const issues = textOf(answer(s, Q.issues));
    const ids = await reportQuestionIds(db);
    const nextNotes = textOf(answer(s, Q.nextNotes || ids.nextNotes)) || textOf(answerNamed(s, /notes for next visit|notas para la próxima visita/i));
    const issueFound = yesNo(answer(s, ids.issueFound) ?? answerNamed(s, /issue found|problema encontrado/i));
    const testOnly = { is_test: v.is_test === true };
    const completedAt = new Date(Number(s.submissionTimestamp ?? Date.now() / 1000) * 1000).toISOString();
    const { data: pay } = await db.rpc('contractor_visit_pay_cents', { _service: v.service_line, _size: v.size_tier ?? 1, _cadence: 'monthly', _tier: null, _surcharge: false, _visit_kind: v.visit_kind });
    const pb = await persistPhotos(db, v.id, 'before', before, completedAt); const pa = await persistPhotos(db, v.id, 'after', after, completedAt);
    if (pb.failed + pa.failed) await alert(db, `photo_copy_fail:${v.jobber_visit_id}`, 'Visit photos could not be copied to Tidy storage', `${v.title}: ${pb.failed + pa.failed} photo(s) kept as Connecteam links only.`, 'digest', testOnly);
    await db.from('jobber_visits').update({ report_submission_id: sid, before_photos: pb.stored, after_photos: pa.stored, checklist_done: checklist, locked_up: locked,
      issues: issues || null, next_visit_notes: nextNotes || null, completed_at: completedAt, status: 'complete', pro_pay_cents: pay ?? null, updated_at: new Date().toISOString() }).eq('id', v.id);
    if (v.user_id) {
      try { await buildVisitShiftNotes(db, { ...v, next_visit_notes: nextNotes || null, status: 'complete' }, { storageOnly: true }); }
      catch (e) { await log(db, 'next_visit_profile', 'error', (e as Error).message, { jobber_visit_id: v.jobber_visit_id, is_test: v.is_test === true }); }
    }
    let jobberErr = '';
    try { await gql(db, `mutation($v:EncodedId!,$i:VisitCompleteInput){visitComplete(visitId:$v,input:$i){visit{id isComplete} userErrors{message path}}}`, { v: v.jobber_visit_id, i: { completedAt } }); }
    catch (e) { jobberErr = (e as Error).message; await alert(db, `jobber_complete_fail:${v.jobber_visit_id}`, 'Could not mark Jobber visit complete', `${v.title}: ${jobberErr}`, 'digest', testOnly); }
    // Pay lines are built by pro-pay from completed visits (Friday statement).
    if (checklist === false || locked === false || issues || issueFound === true) {
      await alert(db, `visit_report_problem:${v.jobber_visit_id}`, `Visit problem reported: ${v.title}`,
        [issueFound === true ? 'Pro answered: Issue found = YES.' : '', checklist === false ? 'Checklist NOT done.' : '', locked === false ? 'Home/car NOT locked up.' : '', issues ? `Issues: ${issues}` : '', issuePhotos.length ? `Photos: ${issuePhotos.join(' ')}` : ''].filter(Boolean).join('\n'),
        'urgent', { jobber_visit_id: v.jobber_visit_id, ...testOnly });
      if (v.is_test === true) await log(db, 'visit_report_problem', 'success', 'test visit: owner alert suppressed', { jobber_visit_id: v.jobber_visit_id, issue_found: issueFound, is_test: true });
    }
    // Every member (no rating gate, per Google policy) gets one review request after their 2nd completed visit.
    if (!v.is_test && v.user_id) {
      const { count } = await db.from('jobber_visits').select('id', { count: 'exact', head: true }).eq('user_id', v.user_id).eq('status', 'complete').eq('is_test', false);
      if (count === 2 && !(await tappedGoogle(db, v.user_id))) {
        const { data: pro } = v.connecteam_user_id ? await db.from('jobber_service_pros').select('pro_name').eq('connecteam_user_id', v.connecteam_user_id).limit(1).maybeSingle() : { data: null };
        const { data: lang } = await db.from('profiles').select('language').eq('user_id', v.user_id).maybeSingle();
        await db.from('member_notifications').upsert({ user_id: v.user_id, kind: 'review_request', dedupe_key: `review_request:${v.user_id}`, related_visit_id: null,
          ...reviewRequestCopy(String(lang?.language ?? 'en') === 'es', String(pro?.pro_name ?? '').split(' ')[0] || null) }, { onConflict: 'dedupe_key', ignoreDuplicates: true });
      }
    }
    let emailed: unknown = null;
    if (opts.emailTo && after.length) emailed = await emailCustomer(db, v, pa.links, opts.emailTo);
    else if (!v.is_test && v.user_id && after.length) emailed = await emailCustomer(db, v, pa.links);
    return { before, after, stored_before: pb.stored, stored_after: pa.stored, copy_failed: pb.failed + pa.failed, checklist, locked, issues, completedAt, jobberErr, emailed };
}

async function emailCustomer(db: SupabaseClient, v: any, after: string[], forceTo?: string) {
  let email: string | undefined = forceTo;
  if (!email) { const { data: u } = await db.auth.admin.getUserById(v.user_id); email = u?.user?.email; if (!email || EXCLUDED_EMAIL.test(email)) return { sent: false, reason: 'excluded' }; }
  const { data: prof } = v.user_id ? await db.from('profiles').select('language, first_name, referral_code').eq('user_id', v.user_id).maybeSingle() : { data: null as any };
  const es = String(prof?.language ?? 'en').trim() === 'es';
  const svc = { cleaning: es ? 'limpieza' : 'cleaning', lawn: es ? 'grama' : 'lawn care', detailing: es ? 'cuidado del carro' : 'car care' }[v.service_line as string] ?? (es ? 'visita' : 'visit');
  const imgs = after.slice(0, 6).map((u) => `<img src="${esc(u)}" alt="" width="260" style="width:260px;max-width:48%;border-radius:10px;margin:4px;display:inline-block">`).join('');
  const res = await sendBrevoEmail({
    to: [{ email }], marketing: false,
    subject: es ? `Tu ${svc} está completa` : `Your ${svc} visit is complete`,
    // Owner V3 mockup 08a/b/c (Dec 22 2026): the first after photo leads the photo report.
    htmlContent: renderV3(v.service_line === 'lawn' ? '08b' : v.service_line === 'detailing' ? '08c' : '08a', es ? 'es' : 'en', { first: prof?.first_name ?? undefined, photo: after[0], url: 'https://jointidy.co/dashboard/reports', referral_link: prof?.referral_code ? `https://jointidy.co/r/${encodeURIComponent(prof.referral_code)}` : undefined, subject: es ? `Tu ${svc} está completa` : `Your ${svc} visit is complete` }).html,
    tags: ['visit-complete'], label: 'visit-complete', idempotencyKey: `visit-photo-email:${v.id}`,
  });
  if (res.sent) await db.from('jobber_visits').update({ customer_emailed_at: new Date().toISOString() }).eq('id', v.id);
  else if (!forceTo) await alert(db, `visit_email_fail:${v.jobber_visit_id}`, 'Visit-complete email failed', `${v.title}: ${res.reason ?? 'unknown'}`, 'digest');
  return { sent: res.sent, to: email, reason: res.reason ?? null };
}

// ---------- webhooks ----------
async function registerWebhooks(db: SupabaseClient) {
  const out: any[] = [];
  for (const topic of ['VISIT_CREATE', 'VISIT_UPDATE', 'VISIT_DESTROY', 'JOB_UPDATE']) {
    try {
      const d = await gql(db, `mutation($i:WebhookEndpointCreateInput!){webhookEndpointCreate(input:$i){webhookEndpoint{id topic url} userErrors{message path}}}`, { i: { topic, url: SITE_FN } });
      out.push({ topic, ok: true, id: d.webhookEndpointCreate.webhookEndpoint?.id });
    } catch (e) { out.push({ topic, ok: false, error: (e as Error).message }); }
  }
  await log(db, 'register_webhooks', out.every((o) => o.ok) ? 'success' : 'warning', JSON.stringify(out));
  return out;
}

// ---------- end-to-end test ----------
async function testE2E(db: SupabaseClient) {
  const steps: Record<string, unknown> = {};
  const c = await gql(db, `mutation($i:ClientCreateInput!){clientCreate(input:$i){client{id properties{id}} userErrors{message path}}}`, { i: {
    firstName: 'ZZ Sync', lastName: 'Test', receivesReminders: false, receivesFollowUps: false, receivesReviewRequests: false,
    properties: [{ address: { street1: '9999 SW Test Ln', city: 'Miami', province: 'FL', postalCode: '33156', country: 'US' } }],
  } });
  const clientId = c.clientCreate.client.id; const propertyId = c.clientCreate.client.properties[0].id;
  steps.client_id = clientId; steps.property_id = propertyId;
  try {
    const start = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const spec = buildSpecs({ plan_lines: [{ service: 'cleaning', size_tier: 2, cadence: 'weekly' }] }, new Date(`${start}T12:00:00Z`))[0];
    const jobId = await createJob(db, propertyId, spec, start, windowFrom('9 AM - 12 PM'), 'Arrival window: 9 AM - 12 PM\nTEST ONLY — ZZ Sync Test. Fill the Tidy Visit Report before you leave.');
    steps.job_id = jobId;
    const j = await gql(db, `query($id:EncodedId!){job(id:$id){id jobNumber title jobStatus visits(first:5){nodes{${VISIT_FIELDS}}}}}`, { id: jobId });
    const visits = j.job.visits.nodes; steps.job_number = j.job.jobNumber; steps.visits = visits.map((v: any) => ({ id: v.id, startAt: v.startAt }));
    if (!visits.length) throw new Error('job created but Jobber returned no visits');
    const r = await upsertVisit(db, visits[0], await proMap(db), CT_OWNER_USER_ID, true);
    steps.mirror_id = r.visit.id; steps.shift_id = r.shift;
    const shift = await getShift(String(r.shift));
    steps.shift_seen_in_connecteam = !!shift; steps.shift_assigned = shift?.assignedUserIds ?? shift?.shifts?.[0]?.assignedUserIds ?? null;
    await deleteShift(String(r.shift)); steps.shift_deleted = !(await getShift(String(r.shift)));
    await db.from('jobber_visits').update({ deleted_at: new Date().toISOString(), status: 'canceled', connecteam_shift_id: null }).eq('id', r.visit.id);
    await closeJob(db, jobId); steps.job_closed = true;
  } catch (e) { steps.error = (e as Error).message; }
  finally {
    try { await gql(db, `mutation($c:EncodedId!){clientArchive(clientId:$c){client{id isArchived} userErrors{message path}}}`, { c: clientId }); steps.client_archived = true; }
    catch (e) { steps.archive_error = (e as Error).message; }
  }
  await log(db, 'test_e2e', steps.error ? 'error' : 'success', JSON.stringify(steps).slice(0, 1900));
  return steps;
}


// ---------- customer skip (Jobber-owned plans) ----------
async function skipVisit(db: SupabaseClient, mirrorId: string) {
  const { data: m } = await db.from('jobber_visits').select('*').eq('id', mirrorId).maybeSingle();
  if (!m) throw new Error('mirror visit not found');
  if (m.customer_skipped_at) return { already: true };
  const d = await gql(db, `mutation($ids:[EncodedId!]!){visitDelete(visitIds:$ids){visits{id} userErrors{message path}}}`, { ids: [m.jobber_visit_id] });
  const errs = d.visitDelete?.userErrors ?? []; if (errs.length) throw new Error(errs.map((e: any) => e.message).join('; '));
  if (m.connecteam_shift_id) await deleteShift(m.connecteam_shift_id);
  await db.from('jobber_visits').update({ customer_skipped_at: new Date().toISOString(), deleted_at: new Date().toISOString(), status: 'canceled', connecteam_shift_id: null }).eq('id', m.id);
  return { skipped: true, jobber_visit_id: m.jobber_visit_id };
}

// Same provider-aware move is used by member and owner controls.
async function moveVisit(db: SupabaseClient, id: string, date: string, opts: { admin?: boolean; reason?: string; actor?: string; now?: number; skipConnecteam?: boolean } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('invalid_date');
  const { data: m } = await db.from('jobber_visits').select('*').eq('id',id).single();
  if (!m || m.deleted_at || m.status !== 'scheduled') throw new Error('visit_not_movable');
  if (opts.skipConnecteam && !m.is_test) throw new Error('connecteam_skip_requires_test');
  const v = (await gql(db, `query($id:EncodedId!){visit(id:$id){${VISIT_FIELDS}}}`, { id: m.jobber_visit_id })).visit;
  const parts = new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(v.startAt));
  const wall = Date.parse(`${date}T${parts}Z`);
  let start = wall;
  for (let i=0;i<3;i++) {
    const local = new Date(start).toLocaleString('sv-SE',{timeZone:'America/New_York'}).replace(' ','T');
    start += wall - Date.parse(`${local}Z`);
  }
  const target = new Date(start).toISOString();
  const policy = opts.admin ? { used: false } : memberMovePolicy(v.startAt,target,opts.now);
  if (policy.error) throw new Error(policy.error);
  if (policy.used) {
    await gql(db, `mutation($v:EncodedId!,$i:VisitCompleteInput){visitComplete(visitId:$v,input:$i){userErrors{message}}}`, {v:v.id,i:{completedAt:new Date().toISOString()}});
    if(m.connecteam_shift_id) await deleteShift(m.connecteam_shift_id);
    await db.from('jobber_visits').update({status:'complete',completed_at:new Date().toISOString(),pay_outcome:'late_cancel',customer_skipped_at:new Date().toISOString(),connecteam_shift_id:null,pro_pay_cents:Math.round(teamBaseCents(m.service_line,m.size_tier,m.visit_kind)*.5)}).eq('id',m.id);
    return {used:true,jobber_visit_id:v.id};
  }
  if (m.connecteam_user_id) {
    const { data: busy } = await db.from('jobber_visits').select('id').eq('connecteam_user_id',m.connecteam_user_id).is('deleted_at',null).neq('id',m.id).lt('start_at',new Date(start+Date.parse(v.endAt)-Date.parse(v.startAt)).toISOString()).gt('end_at',target).neq('status','complete');
    if(busy?.length) throw new Error('pro_not_available');
  }
  const localEnd = new Date(start+Date.parse(v.endAt)-Date.parse(v.startAt)).toLocaleString('sv-SE',{timeZone:'America/New_York'}).replace(' ','T');
  await gql(db, `mutation($id:EncodedId!,$i:VisitEditScheduleInput!){visitEditSchedule(id:$id,input:$i){userErrors{message}}}`, {id:v.id,i:{startAt:{date,time:parts,timezone:'America/New_York'},endAt:{date:localEnd.slice(0,10),time:localEnd.slice(11),timezone:'America/New_York'}}});
  const updated = (await gql(db, `query($id:EncodedId!){visit(id:$id){${VISIT_FIELDS}}}`,{id:v.id})).visit;
  const mirror = await upsertVisit(db,updated,await proMap(db),m.connecteam_user_id ?? undefined,m.is_test,opts.skipConnecteam===true);
  if(opts.admin) await log(db,'admin_move_visit','success',opts.reason??'Owner move',{actor:opts.actor,jobber_visit_id:v.id,from:v.startAt,to:updated.startAt});
  return {used:false,jobber_visit_id:v.id,shift_id:mirror.visit.connecteam_shift_id,start_at:updated.startAt,pro_pay_cents:mirror.visit.pro_pay_cents};
}

// ---------- throwaway client helper ----------
async function withTestClient<T>(db: SupabaseClient, label: string, fn: (propertyId: string, clientId: string) => Promise<T>) {
  const c = await gql(db, `mutation($i:ClientCreateInput!){clientCreate(input:$i){client{id properties{id}} userErrors{message path}}}`, { i: {
    firstName: 'ZZ Sync', lastName: label, receivesReminders: false, receivesFollowUps: false, receivesReviewRequests: false,
    properties: [{ address: { street1: '9999 SW Test Ln', city: 'Miami', province: 'FL', postalCode: '33156', country: 'US' } }],
  } });
  const clientId = c.clientCreate.client.id; const propertyId = c.clientCreate.client.properties[0].id;
  const out: any = { client_id: clientId };
  try { out.result = await fn(propertyId, clientId); } catch (e) { out.error = (e as Error).message; }
  finally {
    // Close every test job and remove every associated shift even when a test fails.
    try {
      const jobs = await gql(db, `query($id:EncodedId!){client(id:$id){jobs(first:100){nodes{id}}}}`, { id: clientId });
      for (const j of jobs.client.jobs.nodes) {
        const { data: mirrors } = await db.from('jobber_visits').select('id,connecteam_shift_id').eq('jobber_job_id', j.id).eq('is_test', true);
        for (const m of mirrors ?? []) {
          if (m.connecteam_shift_id) await deleteShift(m.connecteam_shift_id);
          await db.from('jobber_visits').update({ deleted_at: new Date().toISOString(), connecteam_shift_id: null }).eq('id', m.id);
        }
        await closeJob(db, j.id);
      }
      out.cleanup_verified = true;
    } catch (e) { out.cleanup_error = (e as Error).message; }
    try { await gql(db, `mutation($c:EncodedId!){clientArchive(clientId:$c){client{id isArchived} userErrors{message path}}}`, { c: clientId }); out.client_archived = true; }
    catch (e) { out.archive_error = (e as Error).message; }
  }
  return out;
}

// ---------- simulated Visit Report (real form 20738257 answer shape) ----------
async function testMemberNotes(db:SupabaseClient){
 return await withTestClient(db,'Member Notes Test',async(propertyId,clientId)=>{
  const p={parking_notes:'TEST driveway',pets:'TEST dog secured',special_instructions:'TEST close gate'};
  const home={body:'TEST no bleach',profile:{rooms:'TEST office',products:'TEST fragrance-free'}};
  const car={vehicle_make:'TEST Toyota',vehicle_model:'Camry',vehicle_color:'Blue',vehicle_plate:'TEST123',parking_spot:'TEST driveway',interior_access:'TEST unlocked',spigot_at_parking:true,access_note:'TEST side entry'};
  const checks:any[]=[];const start=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  for(const service of ['cleaning','lawn','detailing']){
   const spec=buildSpecs({plan_lines:[{service,size_tier:2,cadence:'monthly'}]},new Date(`${start}T12:00:00Z`))[0];
   const notes=memberJobNotes(service,p,{lawn_measured_sqft:4200},home,car,'TEST preferred Pro','9 AM – 12 PM');
   const jobId=await createJob(db,propertyId,spec,start,windowFrom('9 AM - 12 PM'),notes);
   const job=await gql(db,`query($id:EncodedId!){job(id:$id){instructions visits(first:1){nodes{${VISIT_FIELDS}}}}}`,{id:jobId});
   if(job.job.instructions!==notes)throw new Error('Job notes did not read back');
   const v=job.job.visits.nodes[0];if(!v)throw new Error('No test visit created');
   const mirrored=await upsertVisit(db,v,await proMap(db),CT_OWNER_USER_ID,true);
   const shift=await getShift(mirrored.visit.connecteam_shift_id);
   if(!shift||!JSON.stringify(shift).includes('TEST preferred Pro'))throw new Error('Connecteam notes readback failed');
   checks.push({service,job_id:jobId,visit_id:v.id,shift_id:mirrored.visit.connecteam_shift_id,job_notes_verified:true,shift_readback:shift});
  }
  await gql(db,`mutation($p:EncodedId!,$i:PropertyEditInput!){propertyEdit(propertyId:$p,input:$i){property{id address{street1}} userErrors{message path}}}`,{p:propertyId,i:{address:{street1:'9998 SW Test Ln',city:'Miami',province:'FL',postalCode:'33156',country:'US'}}});
  const property=await gql(db,`query($id:EncodedId!){client(id:$id){properties{id address{street1}}}}`,{id:clientId});
  return {checks,address_updated:property.client.properties.some((p:any)=>p.id===propertyId&&p.address.street1==='9998 SW Test Ln')};
 });
}
async function testShiftNotes(db: SupabaseClient, testUserId: string) {
  const { data: authData } = await db.auth.admin.getUserById(testUserId);
  const email = authData.user?.email ?? '';
  if (!/^(qa\..*@tidytestmail\.com|agent-test\+.*@example\.com)$/i.test(email)) throw new Error('isolated_qa_member_required');
  const { data: sub } = await db.from('subscriptions').select('*').eq('user_id', testUserId).eq('is_test', true).order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (!sub) throw new Error('test_subscription_required');
  const { data: profile } = await db.from('profiles').select('first_name,last_name').eq('user_id', testUserId).maybeSingle();
  const stamp = Date.now();
  const configs = [
    { key: 'cleaning', service_line: 'cleaning', size_tier: 2, visit_kind: 'standard', title: 'QA House Cleaning' },
    { key: 'lawn', service_line: 'lawn', size_tier: 2, visit_kind: 'standard', title: 'QA Lawn Care' },
    { key: 'car_wash', service_line: 'detailing', size_tier: 2, visit_kind: 'maintenance', title: 'QA Car Wash' },
  ];
  const visitIds = configs.map((config) => `qa-checklist-${stamp}-${config.key}`);
  const samples: Record<string, string> = {};
  try {
    const rows = configs.map((config, index) => ({
      jobber_visit_id: visitIds[index], subscription_id: sub.id, user_id: testUserId,
      service_line: config.service_line, size_tier: config.size_tier, visit_kind: config.visit_kind,
      title: config.title, start_at: new Date(Date.now() + (7 + index) * 86400000).toISOString(), end_at: new Date(Date.now() + (7 + index) * 86400000 + 3 * 3600000).toISOString(),
      address: '9999 SW Test Ln, Miami, FL 33156', customer_first_name: profile?.first_name ?? 'QA', status: 'scheduled', is_test: true,
      connecteam_user_id: CT_OWNER_USER_ID,
      raw: { client: { firstName: profile?.first_name ?? 'QA', lastName: profile?.last_name ?? 'Blocker' }, instructions: 'Arrival window: 9 AM - 12 PM' },
    }));
    const { error: visitError } = await db.from('jobber_visits').insert(rows);
    if (visitError) throw visitError;
    const { data: catalog, error: catalogError } = await db.from('addon_catalog').select('addon_key,display_name,display_name_es,price_cents,contractor_pay_cents,stripe_price_id').eq('addon_key', 'inside_oven_clean').eq('is_active', true).single();
    if (catalogError) throw catalogError;
    const { error: addonError } = await db.from('addon_attaches').insert({
      user_id: testUserId, jobber_visit_id: visitIds[0], addon_key: catalog.addon_key, addon_name: catalog.display_name,
      addon_price_cents: catalog.price_cents, contractor_pay_cents: catalog.contractor_pay_cents, stripe_addon_price_id: catalog.stripe_price_id ?? 'qa_test_only',
      status: 'pending_visit', is_free: true, service_type: 'cleaning',
    });
    if (addonError) throw addonError;
    for (const [index, config] of configs.entries()) {
      const { data: visit } = await db.from('jobber_visits').select('*').eq('jobber_visit_id', visitIds[index]).single();
      for (const language of ['en', 'es'] as const) {
        const built = await buildVisitShiftNotes(db, visit, { language, windowLabel: '9 AM – 12 PM' });
        samples[`${config.key}_${language}`] = built.text;
      }
    }
    const pass = samples.cleaning_en.includes('Size 2') && samples.cleaning_en.includes('Inside Oven Clean · GIFT [PHOTO]')
      && samples.cleaning_es.includes('Limpieza interior del horno') && samples.lawn_en.includes('Mow all turf')
      && samples.lawn_es.includes('Corte todo la grama') && samples.car_wash_en.includes('Hand wash')
      && samples.car_wash_es.includes('Lavado a mano');
    if (!pass) throw new Error('rendered_note_assertion_failed');
    return { pass, provider_writes: false, messages_sent: false, samples };
  } finally {
    await db.from('addon_attaches').delete().eq('jobber_visit_id', visitIds[0]).eq('user_id', testUserId);
    await db.from('jobber_visits').delete().in('jobber_visit_id', [...visitIds, ...visitIds.map((v) => `${v}-prior`)]).eq('is_test', true);
    await db.from('member_service_profile').delete().eq('user_id', testUserId);
  }
}

// ---------- one-off Connecteam readback (form + unpublished open QA shifts) ----------
async function ctReadback(db: SupabaseClient, testUserId: string, only?: string) {
  const { ct, createShift, updateShift, getShift, deleteShift, CT_SCHEDULER_ID } = await import('../_shared/connecteam.ts');
  const save = (key: string, payload: unknown) => db.from('connecteam_readback').insert({ key, payload });
  // Sweep any QA readback shift a cut-off earlier run left behind (unpublished, open, never seen by a Pro).
  try {
    const now = Math.floor(Date.now() / 1000);
    const list: any = await ct('GET', `/scheduler/v1/schedulers/${CT_SCHEDULER_ID}/shifts?startTime=${now}&endTime=${now + 60 * 86400}&limit=500`);
    const stale = (list?.data?.shifts ?? []).filter((x: any) => /^\[QA readback\]/.test(String(x.title ?? '')) || /qa-readback-/.test(JSON.stringify(x.notes ?? '')));
    const swept: string[] = [];
    for (const x of stale) { try { await deleteShift(String(x.id)); swept.push(String(x.id)); } catch { /* keep going */ } }
    if (swept.length) await save('swept_stale_qa_shifts', { swept });
  } catch (e) { await save('sweep_error', { error: (e as Error).message }); }
  if (!only) try {
    const form: any = await ct('GET', `/forms/v1/forms/${CT_VISIT_REPORT_FORM_ID}`);
    const f = form?.data ?? form;
    await save('visit_report_form', { form_id: CT_VISIT_REPORT_FORM_ID, name: f?.name ?? f?.title ?? null, questions: f?.questions ?? f?.formQuestions ?? null, raw: form });
  } catch (e) { await save('visit_report_form_error', { error: (e as Error).message }); }

  const { data: authData } = await db.auth.admin.getUserById(testUserId);
  if (!/^qa\..*@tidytestmail\.com$/i.test(authData.user?.email ?? '')) { await save('error', { error: 'isolated_qa_member_required' }); return; }
  const { data: sub } = await db.from('subscriptions').select('*').eq('user_id', testUserId).eq('is_test', true).order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (!sub) { await save('error', { error: 'test_subscription_required' }); return; }
  const { data: access } = await db.rpc('jobber_member_shift_access', { _user: testUserId });
  const secret = String(access ?? '').trim();
  const stamp = Date.now();
  const configs = [
    { key: 'cleaning', service_line: 'cleaning', visit_kind: 'standard', title: 'QA House Cleaning' },
    { key: 'lawn', service_line: 'lawn', visit_kind: 'standard', title: 'QA Lawn Care' },
    { key: 'car_wash', service_line: 'detailing', visit_kind: 'maintenance', title: 'QA Car Wash' },
  ].filter((c) => !only || c.key === only);
  if (!configs.length) { await save('error', { error: `unknown_service:${only}` }); return; }
  const visitIds = configs.map((c) => `qa-readback-${stamp}-${c.key}`);
  const shiftIds: string[] = [];
  const checks: Record<string, boolean> = {};
  const strip = (h: string) => h.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\n{3,}/g, '\n\n').trim();
  try {
    const start = Date.now() + 30 * 86400000;
    const { error: ve } = await db.from('jobber_visits').insert(configs.map((c, i) => ({
      jobber_visit_id: visitIds[i], subscription_id: sub.id, user_id: testUserId, service_line: c.service_line, size_tier: 2, visit_kind: c.visit_kind,
      title: c.title, start_at: new Date(start + i * 86400000).toISOString(), end_at: new Date(start + i * 86400000 + 3 * 3600000).toISOString(),
      address: '9999 SW Test Ln, Miami, FL 33156', customer_first_name: 'QA', status: 'scheduled', is_test: true, connecteam_user_id: null,
      raw: { client: { firstName: 'QA', lastName: 'Blocker' }, instructions: 'Arrival window: 9 AM - 12 PM' },
    })));
    if (ve) throw ve;
    const prior = new Date(Date.now() - 7 * 86400000).toISOString();
    const { error: pe } = await db.from('jobber_visits').insert(configs.map((c, i) => ({
      jobber_visit_id: `${visitIds[i]}-prior`, subscription_id: sub.id, user_id: testUserId, service_line: c.service_line, size_tier: 2, visit_kind: c.visit_kind,
      title: `${c.title} (prior)`, start_at: prior, end_at: prior, completed_at: prior, address: '9999 SW Test Ln, Miami, FL 33156', customer_first_name: 'QA',
      status: 'complete', is_test: true, connecteam_user_id: null, next_visit_notes: `QA last-visit note (${c.key}): dog stays in back room.`, raw: {},
    })));
    if (pe) throw pe;
    if (configs[0].key === 'cleaning') {
    const { data: cat } = await db.from('addon_catalog').select('addon_key,display_name,price_cents,contractor_pay_cents,stripe_price_id').eq('addon_key', 'inside_oven_clean').single();
    await db.from('addon_attaches').insert({ user_id: testUserId, jobber_visit_id: visitIds[0], addon_key: cat!.addon_key, addon_name: cat!.display_name, addon_price_cents: cat!.price_cents, contractor_pay_cents: cat!.contractor_pay_cents, stripe_addon_price_id: cat!.stripe_price_id ?? 'qa_test_only', status: 'pending_visit', is_free: true, service_type: 'cleaning' });
    const { data: paid } = await db.from('addon_catalog').select('addon_key,display_name,price_cents,contractor_pay_cents,stripe_price_id').eq('addon_key', 'inside_fridge_clean').single();
    await db.from('addon_attaches').insert({ user_id: testUserId, jobber_visit_id: visitIds[0], addon_key: paid!.addon_key, addon_name: paid!.display_name, addon_price_cents: paid!.price_cents, contractor_pay_cents: paid!.contractor_pay_cents, stripe_addon_price_id: paid!.stripe_price_id ?? 'qa_test_only', status: 'pending_visit', is_free: false, service_type: 'cleaning' });
    }
    for (const [i, c] of configs.entries()) {
      const { data: visit } = await db.from('jobber_visits').select('*').eq('jobber_visit_id', visitIds[i]).single();
      for (const lang of ['en', 'es'] as const) {
        const built = await buildVisitShiftNotes(db, visit, { language: lang, windowLabel: '9 AM – 12 PM' });
        const input = { title: `[QA readback] ${c.title} ${lang.toUpperCase()}`, startTime: Math.floor(Date.parse(visit.start_at) / 1000), endTime: Math.floor(Date.parse(visit.end_at) / 1000), address: visit.address, notesHtml: '<p>pending</p>', assignedUserId: null, published: false };
        const created = await createShift(input); shiftIds.push(created);
        const id = await updateShift(created, { ...input, notesHtml: built.html }); // proves notes are editable
        if (id !== created) shiftIds.push(id);
        const back: any = await getShift(id);
        const shift = back?.shifts?.[0] ?? back;
        const html = (shift?.notes ?? []).map((n: any) => n.html ?? n.text ?? '').join('\n');
        const textBack = strip(html);
        const es = lang === 'es';
        const H = es ? { profile: 'PERFIL DEL HOGAR', notes: 'NOTAS DE VISITAS ANTERIORES', checklist: 'LISTA DE TRABAJO', arrive: /LLEGADA/, finish: /\bFINAL\b/g, addons: 'ADICIONALES RESERVADOS', gift: 'REGALO', out: 'FUERA DEL ALCANCE' }
          : { profile: 'HOME PROFILE', notes: 'NOTES FROM LAST VISITS', checklist: 'CHECKLIST', arrive: /ARRIV/, finish: /FINISH/g, addons: 'BOOKED ADD-ONS', gift: 'GIFT', out: 'OUT OF SCOPE' };
        const k = `${c.key}_${lang}`;
        const ck = textBack.indexOf(H.checklist), out = textBack.indexOf(H.out);
        const lines = (ck >= 0 ? textBack.slice(ck, out > ck ? out : undefined) : '').split('\n').map((l) => l.trim());
        const body = lines.join('\n');
        const isArrive = (l: string) => (es ? /^LLEGADA/ : /^(Arrive|Wash arrival)$/i).test(l);
        const isFinish = (l: string) => (es ? /^FINAL/ : /^(Finish|.+ finish)$/i).test(l);
        const arrive = lines.findIndex(isArrive);
        const finish = lines.reduce((a, l, n) => (isFinish(l) ? n : a), -1);
        const addonLine = lines.indexOf(H.addons);
        checks[`${k}:member_profile_present`] = textBack.includes(H.profile) && textBack.includes('QA');
        checks[`${k}:last_visit_notes_present`] = textBack.includes(H.notes) && textBack.includes(`QA last-visit note (${c.key})`);
        checks[`${k}:order_arrive_service_addons_finish`] = arrive >= 0 && finish > arrive + 3 && (c.key !== 'cleaning' || (addonLine > arrive && addonLine < finish));
        checks[`${k}:no_entry_codes_on_open_shift`] = !(secret && textBack.includes(secret)) && shift?.isOpenShift !== false;
        checks[`${k}:single_spot`] = shift?.openSpots == null || Number(shift.openSpots) === 1;
        checks[`${k}:unpublished`] = shift?.isPublished === false;
        if (c.key === 'cleaning') {
          checks[`${k}:only_booked_addons`] = /oven|horno/i.test(textBack) && /fridge|refrigerador|nevera/i.test(textBack) && addonLine >= 0 && !/cabinet|gabinete|window|ventana/i.test(lines.slice(addonLine, finish).join(' '));
          checks[`${k}:gift_marked`] = new RegExp(`(oven|horno)[^\\n]*${H.gift}`, 'i').test(textBack) && !new RegExp(`(fridge|refrigerador|nevera)[^\\n]*${H.gift}`, 'i').test(textBack);
        } else {
          checks[`${k}:no_addons`] = !/oven|horno|fridge|refrigerador/i.test(textBack) && !textBack.includes(H.addons);
        }
        await save(`shift_notes:${k}`, { shift_id: id, language: lang, service: c.key, text: textBack, html, built_text: built.text });
      }
    }
  } catch (e) { await save('error', { error: (e as Error).message }); }
  finally {
    const deleted: Record<string, string> = {};
    for (const id of shiftIds) { try { await deleteShift(id); deleted[id] = 'deleted'; } catch (e) { deleted[id] = (e as Error).message; } }
    await db.from('addon_attaches').delete().eq('jobber_visit_id', visitIds[0]).eq('user_id', testUserId);
    await db.from('jobber_visits').delete().in('jobber_visit_id', [...visitIds, ...visitIds.map((v) => `${v}-prior`)]).eq('is_test', true);
    await db.from('member_service_profile').delete().eq('user_id', testUserId);
    const pass = Object.values(checks).length > 0 && Object.values(checks).every(Boolean);
    await save(only ? `checks:${only}` : 'checks', { pass, checks, deleted, messages_sent: false });
  }
}

// One isolated test: a QA visit gets a simulated report with the two new questions answered.
async function testReportFields(db: SupabaseClient, testUserId: string) {
  const { data: u } = await db.auth.admin.getUserById(testUserId);
  if (!/^qa\..*@tidytestmail\.com$/i.test(u.user?.email ?? '')) throw new Error('isolated_qa_member_required');
  const { data: sub } = await db.from('subscriptions').select('id').eq('user_id', testUserId).eq('is_test', true).limit(1).maybeSingle();
  reportIdCache = null; const ids = await reportQuestionIds(db);
  const vid = `qa-reportfields-${Date.now()}`; const start = new Date(Date.now() - 3 * 3600000).toISOString();
  await db.from('jobber_visits').insert({ jobber_visit_id: vid, subscription_id: sub?.id ?? null, user_id: testUserId, service_line: 'cleaning', size_tier: 2, visit_kind: 'standard', title: 'QA report fields', start_at: start, end_at: start, address: '9999 SW Test Ln, Miami, FL 33156', customer_first_name: 'QA', status: 'scheduled', is_test: true, raw: {} });
  const { data: v } = await db.from('jobber_visits').select('*').eq('jobber_visit_id', vid).single();
  const note = `QA test note ${new Date().toISOString().slice(11, 16)}: side gate sticks, lift to open.`;
  const sub2 = { formSubmissionId: `sim-fields-${Date.now()}`, formId: CT_VISIT_REPORT_FORM_ID, submittingUserId: CT_OWNER_USER_ID, submissionTimestamp: Math.floor(Date.now() / 1000),
    answers: [
      { questionId: `${Q.checklist}-sim`, questionType: 'yesNo', yesNoOptionId: 0 }, { questionId: `${Q.locked}-sim`, questionType: 'yesNo', yesNoOptionId: 0 },
      { questionId: ids.nextNotes, questionType: 'openEnded', value: note }, { questionId: ids.issueFound, questionType: 'yesNo', yesNoOptionId: 0 },
    ] };
  const t0 = new Date().toISOString();
  await processReport(db, sub2, sub2.formSubmissionId, v);
  const { data: after } = await db.from('jobber_visits').select('next_visit_notes,status').eq('id', v.id).single();
  // Build the NEXT visit's shift notes (storage only, nothing sent to Connecteam) and look for the note there.
  const nextVisit = { ...v, id: undefined, jobber_visit_id: `${vid}-next`, start_at: new Date(Date.now() + 2 * 86400000).toISOString(), connecteam_shift_id: null };
  const nextEn = await buildVisitShiftNotes(db, nextVisit, { language: 'en', storageOnly: true }).catch((e) => ({ error: String(e) }));
  const nextEs = await buildVisitShiftNotes(db, nextVisit, { language: 'es', storageOnly: true }).catch((e) => ({ error: String(e) }));
  const prof = [nextEn, nextEs];
  const { data: logs } = await db.from('integration_logs').select('event').gte('created_at', t0).eq('event', 'visit_report_problem');
  const { count: realAlerts } = await db.from('admin_alerts').select('id', { count: 'exact', head: true }).like('dedupe_key', `%${vid}%`);
  const result = { mapped_ids: ids, notes_saved_on_visit: after?.next_visit_notes === note, next_shift_notes_en_has_note: JSON.stringify(nextEn).includes(note), next_shift_notes_es_has_note: JSON.stringify(nextEs).includes(note), profile_has_note: JSON.stringify(prof).includes(note),
    issue_alert_triggered: (logs ?? []).length > 0, owner_alerts_written_for_test: realAlerts ?? 0, note };
  await db.from('jobber_visits').delete().eq('jobber_visit_id', vid).eq('is_test', true);
  await db.from('member_service_profile').delete().eq('user_id', testUserId);
  await db.from('connecteam_readback').insert({ key: 'report_fields_test', payload: result });
  return result;
}

const TEST_PHOTO = (n: string) => `https://jointidy.co/og-founding.jpg?test=${n}`;
async function testReport(db: SupabaseClient) {
  const steps: Record<string, unknown> = {};
  const t0 = new Date().toISOString();
  const out = await withTestClient(db, 'Report Test', async (propertyId) => {
    const start = new Date(Date.now() - 86400000 * 0).toISOString().slice(0, 10);
    const spec = buildSpecs({ plan_lines: [{ service: 'cleaning', size_tier: 2, cadence: 'monthly' }] }, new Date(`${start}T12:00:00Z`))[0];
    const jobId = await createJob(db, propertyId, spec, start, windowFrom('9 AM - 12 PM'), 'Arrival window: 9 AM - 12 PM\nTEST ONLY — simulated Visit Report.');
    steps.job_id = jobId;
    const j = await gql(db, `query($id:EncodedId!){job(id:$id){visits(first:3){nodes{${VISIT_FIELDS}}}}}`, { id: jobId });
    const jv = j.job.visits.nodes[0]; if (!jv) throw new Error('no visit');
    const r = await upsertVisit(db, jv, await proMap(db), CT_OWNER_USER_ID, true);
    steps.jobber_visit_id = jv.id; steps.mirror_id = r.visit.id; steps.shift_id = r.shift;
    const ts = Math.floor(Date.parse(jv.startAt) / 1000) + 2 * 3600;
    const submission = {
      formSubmissionId: `sim-${Date.now()}`, formId: 20738257, submittingUserId: CT_OWNER_USER_ID, submissionTimestamp: ts,
      answers: [
        { questionId: `${Q.service}-sim`, questionType: 'multipleChoice', selectedAnswers: [{ text: 'House Cleaning' }] },
        { questionId: `${Q.customer}-sim`, questionType: 'openEnded', value: 'ZZ Sync 9999 SW Test Ln' },
        { questionId: `${Q.before}-sim`, questionType: 'image', images: [{ url: TEST_PHOTO('before1') }, { url: TEST_PHOTO('before2') }] },
        { questionId: `${Q.checklist}-sim`, questionType: 'yesNo', yesNoOptionId: 0, value: 'Yes' },
        { questionId: `${Q.after}-sim`, questionType: 'image', images: [{ url: TEST_PHOTO('after1') }, { url: TEST_PHOTO('after2') }] },
        { questionId: `${Q.locked}-sim`, questionType: 'yesNo', yesNoOptionId: 0, value: 'Yes' },
        { questionId: `${Q.issues}-sim`, questionType: 'openEnded', value: '' },
      ],
    };
    const { data: cand } = await db.from('jobber_visits').select('*').eq('id', r.visit.id);
    const matched = matchVisit(submission, cand ?? []);
    steps.matched = matched?.id === r.visit.id;
    if (!matched) throw new Error('simulated submission did not match');
    steps.processed = await processReport(db, submission, submission.formSubmissionId, matched, {});
    const chk = await gql(db, `query($id:EncodedId!){visit(id:$id){id isComplete}}`, { id: jv.id });
    steps.jobber_visit_complete = chk.visit?.isComplete;
    const { data: mirror } = await db.from('jobber_visits').select('status, completed_at, before_photos, after_photos, checklist_done, locked_up').eq('id', r.visit.id).single();
    steps.mirror = mirror;
    // pay line via pro-pay (test data only)
    const pr = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/pro-pay`, { method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'build_week_test', week_start: String(mirror?.completed_at).slice(0, 10) }) });
    steps.pay_build = pr.status;
    const { data: lines } = await db.from('pro_pay_lines').select('id, line_key, kind, pay_cents, connecteam_user_id').eq('is_test', true).like('line_key', `%${jv.id}%`);
    steps.pay_lines = lines;
    // cleanup
    await db.from('pro_pay_lines').delete().eq('is_test', true).gte('created_at', t0);
    if (r.shift && r.shift !== 'skipped') await deleteShift(String(r.shift));
    const { data: m2 } = await db.from('jobber_visits').select('connecteam_shift_id').eq('id', r.visit.id).single();
    if (m2?.connecteam_shift_id) await deleteShift(m2.connecteam_shift_id);
    await db.from('jobber_visits').update({ deleted_at: new Date().toISOString(), connecteam_shift_id: null }).eq('id', r.visit.id);
    await closeJob(db, jobId); steps.job_closed = true; steps.cleaned_up = true;
    return steps;
  });
  if (!out.result) out.partial_steps = steps;
  await log(db, 'test_report', out.error ? 'error' : 'success', JSON.stringify(out).slice(0, 1900));
  return out;
}

// ---------- car-wash add-on mapping ----------
async function testCarWash(db: SupabaseClient) {
  const cat = await loadCatalog(db);
  const keys = ['wash_1_x1', 'wash_1_x2', 'wash_2_x1', 'wash_2_x2', 'wash_3_x1', 'wash_3_x2'];
  const mapping = keys.map((k) => { const sp = buildSpecs({ plan_lines: [], car_wash_key: k }, new Date('2026-11-10T12:00:00Z')).find((x) => x.key === 'car_wash')!;
    return { key: k, item: sp.items[0].name, rrule: sp.rrule, in_jobber_catalog: cat.has(sp.items[0].name) }; });
  const live = await withTestClient(db, 'Car Wash Test', async (propertyId) => {
    const res: any[] = [];
    for (const k of ['wash_2_x1', 'wash_2_x2']) {
      const sp = buildSpecs({ plan_lines: [], car_wash_key: k }, new Date(`${new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)}T12:00:00Z`)).find((x) => x.key === 'car_wash')!;
      const start = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
      const jobId = await createJob(db, propertyId, sp, start, windowFrom('9 AM - 11 AM'), 'TEST ONLY — car wash add-on mapping.');
      // Jobber generates recurring visits asynchronously after jobCreate returns.
      await new Promise((resolve) => setTimeout(resolve, 15000));
      const j = await gql(db, `query($id:EncodedId!,$f:VisitFilterAttributes){job(id:$id){id title startAt endAt visitSchedule{startDate endDate recurrenceSchedule{calendarRule friendly}} lineItems{nodes{name quantity}} visitsInfo{futureCount scheduledCount} visits(first:100,filter:$f){nodes{startAt} pageInfo{hasNextPage}}}}`, { id: jobId, f: { onlyRelevantToBillingPeriod: false, startAt: { after: `${start}T00:00:00Z`, before: new Date(Date.parse(`${start}T00:00:00Z`) + 366 * 86400000).toISOString() } } });
      const starts = (j.job.visits.nodes ?? []).map((v: any) => v.startAt);
      const firstMonth = starts.filter((t: string) => Date.parse(t) < Date.parse(start) + 31 * 86400000).length;
      const expected = k.endsWith('x2') ? 24 : 12;
      if (starts.length !== expected) throw new Error(`${k}: expected ${expected} yearly visits, got ${starts.length}; ${JSON.stringify(j.job)}`);
      res.push({ key: k, job_id: jobId, title: j.job.title, line_items: j.job.lineItems.nodes, visits_in_first_31_days: firstMonth, yearly_visits: starts.length, expected_yearly_visits: expected, visit_starts: starts, rrule: sp.rrule });
      await closeJob(db, jobId);
    }
    return res;
  });
  await log(db, 'test_carwash', live.error ? 'error' : 'success', JSON.stringify({ mapping, live }).slice(0, 1900));
  return { mapping, live };
}

// ---------- full order matrix audit (throwaway ZZ Sync client; shifts to owner, notifyUsers=false) ----------
async function auditMatrix(db: SupabaseClient, testUser: string) {
  const { data: lc } = await db.from('launch_config').select('first_visit_date').eq('scope', 'cleaning').maybeSingle();
  const start = String(lc?.first_visit_date ?? new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const cat = await loadCatalog(db);
  const prof = { parking_notes: 'TEST driveway left', pets: 'TEST dog crated', special_instructions: 'TEST shoes off' };
  const configs: any[] = [
    ...[1, 2, 3, 4, 5].map((n, i) => ({ label: `cleaning_size${n}`, sub: { plan_lines: [{ service: 'cleaning', size_tier: n, cadence: ['weekly', 'biweekly', 'monthly'][i % 3] }], has_water_spigot: true, has_electrical_outlet: true } })),
    { label: 'cleaning_size2_monthly', sub: { plan_lines: [{ service: 'cleaning', size_tier: 2, cadence: 'monthly' }] } },
    ...[1, 2, 3].map((n, i) => ({ label: `lawn_size${n}`, sub: { plan_lines: [{ service: 'lawn', size_tier: n, cadence: ['biweekly', 'weekly', 'monthly'][i] }], lawn_measured_sqft: 3000 * n, has_water_spigot: false } })),
    { label: 'shine_wash_size2', sub: { plan_lines: [{ service: 'detailing', size_tier: 2, cadence: 'monthly' }] } },
    { label: 'car_wash_addon', sub: { plan_lines: [], car_wash_key: 'wash_2_x2' } },
  ];
  return await withTestClient(db, 'Audit Matrix', async (propertyId) => {
    const jobs: any[] = []; const fails: string[] = [];
    for (const c of configs) for (const spec of buildSpecs(c.sub, new Date(`${start}T12:00:00Z`))) {
      const notes = memberJobNotes(spec.service, prof, c.sub, { body: 'TEST no bleach' }, { vehicle_make: 'TEST Toyota', vehicle_plate: 'TEST1' }, 'TEST Pro', '9 AM – 12 PM');
      const id = await createJob(db, propertyId, spec, start, windowFrom('9 AM - 12 PM'), notes);
      jobs.push({ label: c.label, key: spec.key, spec, notes, id });
    }
    await new Promise((r) => setTimeout(r, 15000));
    const results: any[] = [];
    for (const j of jobs) {
      const d = await gql(db, `query($id:EncodedId!){job(id:$id){id jobNumber title jobStatus instructions lineItems{nodes{name unitPrice quantity}} visits(first:12){nodes{${VISIT_FIELDS}}}}}`, { id: j.id });
      const job = d.job; const items = job.lineItems.nodes; const visits = job.visits.nodes;
      const want = j.spec.items.map((i: any) => ({ name: i.name, price: i.price ?? cat.get(i.name)?.price }));
      const itemsOk = want.length === items.length && want.every((w: any) => items.some((x: any) => x.name === w.name && Number(x.unitPrice) === Number(w.price)));
      const firstDay = visits[0] ? new Date(visits[0].startAt).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }) : null;
      const gaps = visits.slice(0, 3).map((v: any, i: number, a: any[]) => i ? Math.round((Date.parse(v.startAt) - Date.parse(a[i - 1].startAt)) / 86400000) : null).filter((x: any) => x !== null);
      const r = { label: j.label, key: j.key, job_number: job.jobNumber, title: job.title, items, items_ok: itemsOk, notes_ok: job.instructions === j.notes, first_visit: firstDay, first_visit_ok: firstDay === start || j.key === 'detailing_full' || j.key === 'car_wash' || j.key === 'detailing_wash', rrule: j.spec.rrule, gaps_days: gaps, visits: visits.length };
      if (!r.items_ok || !r.notes_ok || !r.first_visit_ok || !visits.length) fails.push(j.label + ':' + j.key);
      results.push(r); j.visits = visits;
    }
    // First cleaning visit → shift; gift ($0) + paid add-on → Jobber line items + shift notes; remove paid → both drop it.
    const cj = jobs.find((j) => j.label === 'cleaning_size2_monthly')!; const v0 = cj.visits[0];
    const pros = await proMap(db);
    const ins = await db.from('addon_attaches').insert([
      { user_id: testUser, jobber_visit_id: v0.id, addon_key: 'audit_gift', stripe_addon_price_id: 'audit_gift', addon_name: 'AUDIT Inside Fridge', addon_price_cents: 4500, contractor_pay_cents: 1800, status: 'pending_visit', is_free: true, service_type: 'cleaning' },
      { user_id: testUser, jobber_visit_id: v0.id, addon_key: 'audit_paid', stripe_addon_price_id: 'audit_paid', addon_name: 'AUDIT Inside Oven', addon_price_cents: 3900, contractor_pay_cents: 1560, status: 'pending_visit', is_free: false, service_type: 'cleaning' },
    ]).select('id,addon_key');
    if (ins.error) throw new Error('attach insert: ' + ins.error.message);
    const readVisit = async () => (await gql(db, `query($id:EncodedId!){visit(id:$id){${VISIT_FIELDS}}}`, { id: v0.id })).visit;
    const addons: any = {};
    try {
      const m1 = await upsertVisit(db, await readVisit(), pros, CT_OWNER_USER_ID, true);
      const again = await upsertVisit(db, await readVisit(), pros, CT_OWNER_USER_ID, true); // idempotency: no duplicate lines
      const vis1 = await readVisit(); const sh1 = JSON.stringify(await getShift(String(m1.visit.connecteam_shift_id ?? again.visit.connecteam_shift_id)));
      addons.after_attach = vis1.lineItems.nodes.map((n: any) => `${n.name}=${n.unitPrice}`);
      addons.gift_line_zero = vis1.lineItems.nodes.some((n: any) => n.name === 'Add-on: AUDIT Inside Fridge (gift)' && Number(n.unitPrice) === 0);
      addons.paid_line_price = vis1.lineItems.nodes.some((n: any) => n.name === 'Add-on: AUDIT Inside Oven' && Number(n.unitPrice) === 39);
      addons.no_duplicates = vis1.lineItems.nodes.filter((n: any) => String(n.name).startsWith('Add-on: ')).length === 2;
      addons.shift_has_both = sh1.includes('AUDIT Inside Fridge') && sh1.includes('AUDIT Inside Oven');
      addons.shift_has_access_notes = sh1.includes('TEST dog crated') && sh1.includes('Arrival window');
      addons.shift_id = m1.visit.connecteam_shift_id;
      await db.from('addon_attaches').update({ status: 'removed', removed_at: new Date().toISOString() }).eq('jobber_visit_id', v0.id).eq('addon_key', 'audit_paid');
      const m2 = await upsertVisit(db, await readVisit(), pros, CT_OWNER_USER_ID, true);
      const vis2 = await readVisit(); const sh2 = JSON.stringify(await getShift(String(m2.visit.connecteam_shift_id)));
      addons.removed_from_jobber = !vis2.lineItems.nodes.some((n: any) => n.name === 'Add-on: AUDIT Inside Oven');
      addons.removed_from_shift = !sh2.includes('AUDIT Inside Oven') && sh2.includes('AUDIT Inside Fridge');
      addons.same_shift = m2.visit.connecteam_shift_id === m1.visit.connecteam_shift_id;
    } finally { await db.from('addon_attaches').delete().eq('jobber_visit_id', v0.id).in('addon_key', ['audit_gift', 'audit_paid']); }
    for (const [k, val] of Object.entries(addons)) if (val === false) fails.push('addons:' + k);
    // Changes: skip one lawn visit; cadence change = close + recreate; cancel = close.
    const changes: any = {};
    const lj = jobs.find((j) => j.label === 'lawn_size2')!; const lv = lj.visits[1];
    const lm = await upsertVisit(db, lv, pros, CT_OWNER_USER_ID, true);
    const sk = await skipVisit(db, lm.visit.id);
    const gone = await gql(db, `query($id:EncodedId!){job(id:$id){visits(first:12){nodes{id}}}}`, { id: lj.id });
    changes.skip_removed_in_jobber = !gone.job.visits.nodes.some((n: any) => n.id === lv.id) && !!sk.skipped;
    changes.skip_shift_deleted = !(await getShift(String(lm.visit.connecteam_shift_id)));
    const newSpec = buildSpecs({ plan_lines: [{ service: 'lawn', size_tier: 2, cadence: 'monthly' }] }, new Date(`${start}T12:00:00Z`))[0];
    changes.cadence_sig_changed = sig(newSpec) !== sig(lj.spec);
    await closeJob(db, lj.id);
    const closed = await gql(db, `query($id:EncodedId!){job(id:$id){jobStatus visits(first:12){nodes{startAt isComplete}}}}`, { id: lj.id });
    const newId = await createJob(db, propertyId, newSpec, start, windowFrom('9 AM - 12 PM'), lj.notes);
    changes.old_job_status = closed.job.jobStatus; changes.old_job_future_visits = closed.job.visits.nodes.filter((n: any) => !n.isComplete && Date.parse(n.startAt) > Date.now()).length;
    changes.new_job_created = !!newId;
    if (!changes.skip_removed_in_jobber || !changes.skip_shift_deleted || changes.old_job_future_visits !== 0) fails.push('changes');
    return { start, results, addons, changes, fails, pass: fails.length === 0 };
  });
}

async function auditOnsite(db: SupabaseClient) {
  const key = Deno.env.get('STRIPE_TEST_SECRET_KEY');
  if (!key?.startsWith('sk_test_')) throw new Error('test_key_required');
  const stripe = new Stripe(key, {apiVersion:'2024-12-18.acacia',httpClient:Stripe.createFetchHttpClient()});
  const password = `Audit-${crypto.randomUUID()}-aA1`;
  const email = `agent-test+onsite-${crypto.randomUUID()}@example.com`;
  const {data:account,error:authError} = await db.auth.admin.createUser({email,password,email_confirm:true});
  if (authError || !account.user) throw new Error(authError?.message ?? 'test_user_missing');
  const uid = account.user.id;
  let customerId: string | null = null;
  let applicantId: string | null = null;
  let siteSub: string | null = null;
  let mirrorId: string | null = null;
  let path: string | null = null;
  try {
    const visa = await stripe.paymentMethods.create({type:'card',card:{token:'tok_visa'}});
    const customer = await stripe.customers.create({email,payment_method:visa.id,invoice_settings:{default_payment_method:visa.id},metadata:{tidy_audit:'onsite'}});customerId=customer.id;
    const {data:sub,error:se}=await db.from('subscriptions').insert({user_id:uid,stripe_customer_id:customer.id,status:'canceled',is_test:true,services:['cleaning'],monthly_total_cents:13900}).select('id').single();
    if(se)throw se;siteSub=sub.id;
    const {data:ap,error:ae}=await db.from('applicants').insert({first_name:'Audit',last_name:'Onsite',email,phone:'2025550198',is_test_row:true,contractor_id:uid}).select('id').single();
    if(ae)throw ae;applicantId=ap.id;
    const {error:linkError}=await db.from('applicants').update({contractor_id:uid}).eq('id',ap.id).eq('is_test_row',true);if(linkError)throw linkError;
    const {error:pe}=await db.from('pro_pay_profiles').insert({connecteam_user_id:CT_OWNER_USER_ID,name:'Audit only',email,is_test:true,applicant_id:ap.id,active:false});if(pe)throw pe;
    const userClient = (await import('https://esm.sh/@supabase/supabase-js@2.45.4')).createClient(Deno.env.get('SUPABASE_URL') ?? '',Deno.env.get('SUPABASE_ANON_KEY') ?? '',{auth:{persistSession:false}});
    const login=await userClient.auth.signInWithPassword({email,password});if(login.error||!login.data.session)throw login.error??new Error('no_test_session');
    const token=login.data.session.access_token;
    const call=async(name:string,body:any)=>{const r=await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/${name}`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};};
    return await withTestClient(db,'Onsite audit',async propertyId=>{
      const start=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'});
      const spec=buildSpecs({plan_lines:[{service:'cleaning',size_tier:1,cadence:'monthly'}]},new Date())[0];
      const job=await createJob(db,propertyId,spec,start,windowFrom('9 AM - 12 PM'),'TEST on-site add-on audit — no notifications');
      let visit:any=null;
      for(let i=0;i<6;i++){const j=await gql(db,`query($id:EncodedId!){job(id:$id){visits(first:1){nodes{${VISIT_FIELDS}}}}}`,{id:job});visit=j.job.visits.nodes[0];if(visit)break;await new Promise(r=>setTimeout(r,2000));}
      if(!visit)throw new Error('job_visits_not_ready');
      const m=await upsertVisit(db,visit,await proMap(db),CT_OWNER_USER_ID,true);mirrorId=m.visit.id;
      path=`${uid}/audit.png`;
      const bytes=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8WQAAAAASUVORK5CYII='),c=>c.charCodeAt(0));
      await db.storage.from('job-condition-photos').upload(path,bytes,{contentType:'image/png',upsert:true});
      const {error:mirrorError}=await db.from('jobber_visits').update({user_id:uid,subscription_id:siteSub,connecteam_user_id:CT_OWNER_USER_ID,start_at:new Date(Date.now()-60000).toISOString(),end_at:new Date(Date.now()+3600000).toISOString(),before_photos:[`storage:${path}`]}).eq('id',mirrorId);
      if(mirrorError)throw mirrorError;
      const {data:addon}=await db.from('addon_catalog').select('addon_key,price_cents,display_name').eq('is_active',true).gt('price_cents',0).contains('services',['cleaning']).neq('addon_key','deep_clean').limit(1).single();
      if(!addon)throw new Error('no_cleaning_addon');
      const request=await call('request-addon',{job_id:mirrorId,addon_key:addon.addon_key,photo_path:path,condition_note:'TEST ONLY outside scope'});
      if(!request.body.ok){
        const a=await db.from('applicants').select('id,contractor_id').eq('contractor_id',uid).maybeSingle();
        const p=await db.from('pro_pay_profiles').select('connecteam_user_id,applicant_id').eq('applicant_id',applicantId).maybeSingle();
        const v=await db.from('jobber_visits').select('connecteam_user_id,user_id').eq('id',mirrorId).maybeSingle();
        throw new Error(`request:${JSON.stringify(request)} mapping:${JSON.stringify({a:a.data,ae:a.error,p:p.data,pe:p.error,v:v.data})}`);
      }
      const approvalToken=String(request.body.approval_url).split('/').pop();
      const approved=await call('addon-request-respond',{token:approvalToken,action:'approve'});
      const duplicate=await call('addon-request-respond',{token:approvalToken,action:'approve'});
      const {data:row}=await db.from('addon_requests').select('id,stripe_payment_intent_id,pro_pay_cents,status').eq('id',request.body.request_id).single();
      if(!row?.stripe_payment_intent_id)throw new Error(`approval:${JSON.stringify(approved)}`);
      const pi=await stripe.paymentIntents.retrieve(row.stripe_payment_intent_id);
      const reread=(await gql(db,`query($id:EncodedId!){visit(id:$id){${VISIT_FIELDS}}}`,{id:visit.id})).visit;
      const mirror=await upsertVisit(db,reread,await proMap(db),CT_OWNER_USER_ID,true);
      const refreshed=(await gql(db,`query($id:EncodedId!){visit(id:$id){${VISIT_FIELDS}}}`,{id:visit.id})).visit;
      const second=await upsertVisit(db,refreshed,await proMap(db),CT_OWNER_USER_ID,true);
      const sh=JSON.stringify(await getShift(String(second.visit.connecteam_shift_id)));
      const expectedPay=Math.round(addon.price_cents*.4);
      const result:any={request_id:row.id,payment_intent:pi.id,job_id:job,visit_id:visit.id,shift_id:mirror.visit.connecteam_shift_id,approved:approved.body.ok,amount:pi.amount,expected:addon.price_cents,pro_pay:row.pro_pay_cents,expected_pay:expectedPay,duplicate_blocked:duplicate.status===409,jobber_line:refreshed.lineItems.nodes.some((l:any)=>String(l.name).includes(addon.display_name)&&Number(l.unitPrice)===addon.price_cents/100),shift_note:sh.includes(esc(addon.display_name)),shift_readback:JSON.parse(sh),no_messages:!request.body.sms_sent&&!request.body.email_sent};
      await stripe.refunds.create({payment_intent:pi.id});
      for(const action of ['decline','expire']){
        const ins=await db.from('addon_requests').insert({job_id:mirrorId,pro_id:uid,customer_id:uid,addon_name:addon.display_name,addon_key:addon.addon_key,amount_cents:addon.price_cents,expires_at:new Date(Date.now()+(action==='expire'?-60000:600000)).toISOString()}).select('id,token').single();if(ins.error)throw ins.error;
        const response=await call('addon-request-respond',{token:ins.data.token,action:action==='expire'?'approve':'decline'});
        const rr=await db.from('addon_requests').select('status,stripe_payment_intent_id').eq('id',ins.data.id).single();
        result[action]={status:rr.data?.status,no_charge:!rr.data?.stripe_payment_intent_id,response:response.status};
      }
      result.pass=result.approved&&pi.status==='succeeded'&&pi.amount===addon.price_cents&&row.pro_pay_cents===expectedPay&&result.duplicate_blocked&&result.jobber_line&&result.shift_note&&result.no_messages&&result.decline.no_charge&&result.expire.no_charge;
      return result;
    });
  } finally {
    await db.from('addon_requests').delete().eq('customer_id',uid);
    await db.from('addon_attaches').delete().eq('user_id',uid);
    if(mirrorId)await db.from('jobber_visits').delete().eq('id',mirrorId).eq('is_test',true);
    if(path)await db.storage.from('job-condition-photos').remove([path]);
    await db.from('pro_pay_profiles').delete().eq('email',email).eq('is_test',true);
    if(applicantId)await db.from('applicants').delete().eq('id',applicantId).eq('is_test_row',true);
    if(siteSub)await db.from('subscriptions').delete().eq('id',siteSub).eq('is_test',true);
    if(customerId)await stripe.customers.del(customerId);
    await db.auth.admin.deleteUser(uid);
  }
}

// ---------- Sync health: DB vs Stripe vs Jobber vs Connecteam, per member/visit ----------
// Safe repairs only (missing Jobber job for an active plan → sync_subscription; missing shift → upsertVisit).
// Anything about money or a closed/foreign job is reported with the exact diff and an urgent owner alert.
async function syncHealth(db: SupabaseClient, opts: { repair?: boolean } = {}) {
  const repair = opts.repair !== false;
  const diffs: any[] = []; const repaired: any[] = []; let subsChecked = 0; let visitsChecked = 0;
  const { data: subs } = await db.from('subscriptions').select('*').eq('status', 'active').not('stripe_subscription_id', 'is', null).eq('is_test', false);
  for (const sub of subs ?? []) {
    subsChecked++;
    const ctx = await memberContext(db, sub);
    if (EXCLUDED_EMAIL.test(ctx.email)) continue;
    // Stripe
    try {
      const key = await stripeSecretKeyForUser(db, sub.user_id);
      if (key) {
        const r = await fetch(`https://api.stripe.com/v1/subscriptions/${sub.stripe_subscription_id}`, { headers: { Authorization: `Bearer ${key}` } });
        const j = await r.json();
        if (!r.ok) diffs.push({ subscription_id: sub.id, system: 'stripe', field: 'subscription', db: sub.stripe_subscription_id, provider: j?.error?.message ?? r.status, safe: false });
        else {
          if (j.status !== 'active' && j.status !== 'trialing') diffs.push({ subscription_id: sub.id, system: 'stripe', field: 'status', db: sub.status, provider: j.status, safe: false });
          if (!!j.pause_collection !== !!sub.pause_collection) diffs.push({ subscription_id: sub.id, system: 'stripe', field: 'pause_collection', db: !!sub.pause_collection, provider: !!j.pause_collection, safe: false });
        }
      }
    } catch (e) { diffs.push({ subscription_id: sub.id, system: 'stripe', field: 'read', provider: (e as Error).message, safe: false }); }
    // Jobber
    const active = !sub.pause_collection && !(sub.paused_until && new Date(sub.paused_until) > new Date());
    if (!active) continue;
    const jobs: Record<string, any> = sub.jobber_job_ids ?? {};
    const specs = buildSpecs(sub, new Date());
    const missing = specs.filter((sp) => !jobs[sp.key]).map((sp) => sp.key);
    const extra = Object.keys(jobs).filter((k) => !specs.some((sp) => sp.key === k));
    for (const sp of specs) {
      const jid = jobs[sp.key]?.job_id; if (!jid) continue;
      try {
        const d = await gql(db, `query($id:EncodedId!){job(id:$id){jobStatus lineItems{nodes{name}}}}`, { id: jid });
        const names = (d.job?.lineItems?.nodes ?? []).map((n: any) => n.name).sort().join(',');
        const want = sp.items.map((i) => i.name).sort().join(',');
        if (!d.job || /archived|closed/i.test(d.job.jobStatus)) diffs.push({ subscription_id: sub.id, system: 'jobber', field: `job:${sp.key}`, db: 'open', provider: d.job?.jobStatus ?? 'missing', safe: true });
        else if (names !== want) diffs.push({ subscription_id: sub.id, system: 'jobber', field: `line_items:${sp.key}`, db: want, provider: names, safe: true });
      } catch (e) { diffs.push({ subscription_id: sub.id, system: 'jobber', field: `job:${sp.key}`, provider: (e as Error).message, safe: false }); }
    }
    if (missing.length || extra.length) diffs.push({ subscription_id: sub.id, system: 'jobber', field: 'jobs', db: specs.map((s) => s.key).join(','), provider: Object.keys(jobs).join(','), safe: true });
    if (repair && diffs.some((d) => d.subscription_id === sub.id && d.system === 'jobber' && d.safe)) {
      try { await syncSubscription(db, sub.id); repaired.push({ subscription_id: sub.id, action: 'sync_subscription' }); }
      catch (e) { diffs.push({ subscription_id: sub.id, system: 'jobber', field: 'repair', provider: (e as Error).message, safe: false }); }
    }
  }
  // Connecteam: every upcoming mirrored visit has a live shift
  const { data: mv } = await db.from('jobber_visits').select('id,jobber_visit_id,connecteam_shift_id,title,start_at').is('deleted_at', null).eq('is_test', false).neq('status', 'complete')
    .gte('start_at', new Date().toISOString()).lte('start_at', new Date(Date.now() + 14 * 86400000).toISOString());
  for (const m of mv ?? []) {
    visitsChecked++;
    const shift = m.connecteam_shift_id ? await getShift(m.connecteam_shift_id) : null;
    if (!shift) {
      diffs.push({ jobber_visit_id: m.jobber_visit_id, system: 'connecteam', field: 'shift', db: m.connecteam_shift_id ?? null, provider: 'missing', safe: true });
      if (repair) { try { await syncVisit(db, m.jobber_visit_id); repaired.push({ jobber_visit_id: m.jobber_visit_id, action: 'sync_visit' }); } catch (e) { diffs.push({ jobber_visit_id: m.jobber_visit_id, system: 'connecteam', field: 'repair', provider: (e as Error).message, safe: false }); } }
    }
  }
  // Dead letters: provider writes that failed in the last day
  const { data: dead } = await db.from('integration_logs').select('id,event,error_message,created_at').eq('source', 'jobber').eq('status', 'error').gte('created_at', new Date(Date.now() - 86400000).toISOString()).neq('event', 'sync_health').limit(50);
  const unsafe = diffs.filter((d) => !d.safe);
  const out = { checked_at: new Date().toISOString(), subscriptions_checked: subsChecked, visits_checked: visitsChecked, diffs, repaired, dead_letters: dead ?? [], unsafe: unsafe.length };
  await log(db, 'sync_health', unsafe.length ? 'error' : 'success', `subs ${subsChecked}, visits ${visitsChecked}, diffs ${diffs.length}, repaired ${repaired.length}, unsafe ${unsafe.length}`, out);
  if (unsafe.length) await alert(db, `sync_health:${new Date().toISOString().slice(0, 10)}`, `Sync health: ${unsafe.length} difference(s) need you`, unsafe.slice(0, 20).map((d) => `${d.system} ${d.field} — ours: ${JSON.stringify(d.db)} / theirs: ${JSON.stringify(d.provider)} (${d.subscription_id ?? d.jobber_visit_id})`).join('\n'), 'urgent', { diffs: unsafe.slice(0, 50) });
  return out;
}

async function backfill(db: SupabaseClient) {
  const { data } = await db.from('subscriptions').select('id, jobber_job_ids').eq('status', 'active');
  const out: any[] = [];
  for (const s of data ?? []) {
    if (s.jobber_job_ids && Object.keys(s.jobber_job_ids).length) continue;
    try { out.push({ id: s.id, ...(await syncSubscription(db, s.id)) }); } catch (e) { out.push({ id: s.id, error: (e as Error).message }); }
  }
  return out;
}

Deno.serve(withCronCompletion(async (req) => {
  const pre = handleCors(req); if (pre) return pre;
  const body = await req.json().catch(() => ({}));
  // Cron dispatch sends x-cron-key, not an admin Bearer session. Only the
  // isolated queue action may use this alternative authenticated entry.
  const queueCron = body.action === 'audit_acceptance_worker' && await isCronAuthorized(req);
  const auth = await requireServiceOrAdmin(req);
  if (!queueCron && !auth.ok) return jsonResponse({ error: auth.error }, auth.status);
  const db = admin();
  return await withConnecteamCaller(String(body.action ?? 'jobber-sync'), jobberActionPriority(body.action), async () => {
  try {
    switch (body.action) {
      case 'sync_subscription': return jsonResponse({ ok: true, result: await syncSubscription(db, body.subscription_id, { allowTest: body.allow_test === true, skipConnecteam: body.allow_test === true && body.skip_connecteam === true }) });
      case 'backfill': return jsonResponse({ ok: true, result: await backfill(db) });
      case 'reconcile': { const r = await reconcile(db, body.days ?? 21); const health = await syncHealth(db).catch((e) => ({ error: (e as Error).message })); return jsonResponse({ ok: true, result: r, health }); }
      case 'sync_health': return jsonResponse({ ok: true, result: await syncHealth(db, { repair: body.repair !== false }) });
      case 'sync_visit': return jsonResponse({ ok: true, result: await syncVisit(db, body.jobber_visit_id) });
      case 'sync_job': {
        const job = await gql(db, `query($id:EncodedId!){job(id:$id){client{firstName}}}`, { id: body.jobber_job_id });
        if (/^ZZ Sync/i.test(job.job?.client?.firstName ?? '')) return jsonResponse({ ok: true, skipped: 'test_runner_owned' });
        return jsonResponse({ ok: true, result: await reconcile(db, 21) });
      }
      case 'poll_reports': return jsonResponse({ ok: true, result: await pollReports(db, { force: body.force === true }) });
      case 'refresh_notes': return jsonResponse({ ok: true, result: await refreshNotes(db, { userId: body.user_id, jobberVisitId: body.jobber_visit_id, connecteamUserId: body.connecteam_user_id, limit: body.limit }) });
      case 'seed_checklists': return jsonResponse({ ok: true, result: await seedProChecklists(db) });
      case 'inspect_connecteam': {
        const form = await ct('GET', `/forms/v1/forms/${CT_VISIT_REPORT_FORM_ID}`);
        return jsonResponse({ ok: true, result: { form, shiftTasks: { supported: false, reason: 'The Scheduler shift create/update API has no shift-task field; Quick Tasks are separate task-board objects.' } } });
      }
      case 'ct_readback': {
        // Service-role/cron only; runs after responding so the scheduler's HTTP timeout cannot cut it off.
        if (auth.ok && auth.kind !== 'service_role') return jsonResponse({ error: 'service_role_only' }, 403);
        const job = ctReadback(db, String(body.test_user_id ?? ''), body.only ? String(body.only) : undefined).catch((e) => db.from('connecteam_readback').insert({ key: 'error', payload: { error: String(e) } }));
        (globalThis as any).EdgeRuntime?.waitUntil?.(job);
        return jsonResponse({ ok: true, started: true });
      }
      case 'form_readback': {
        if (auth.ok && auth.kind !== 'service_role') return jsonResponse({ error: 'service_role_only' }, 403);
        const form: any = await ct('GET', `/forms/v1/forms/${CT_VISIT_REPORT_FORM_ID}`);
        const questions = form?.data?.questions ?? [];
        await db.from('connecteam_readback').insert({ key: 'visit_report_form', payload: { form_id: CT_VISIT_REPORT_FORM_ID, name: form?.data?.formName ?? null, questions, raw: form } });
        reportIdCache = null;
        return jsonResponse({ ok: true, result: { name: form?.data?.formName, questions: questions.map((q: any) => ({ id: q.questionId, type: q.questionType, required: q.submissionRequired, title: q.title })), mapped: reportQuestionIdsFrom(questions) } });
      }
      case 'sweep_qa_shifts': {
        if (auth.ok && auth.kind !== 'service_role') return jsonResponse({ error: 'service_role_only' }, 403);
        const now = Math.floor(Date.now() / 1000); const found: string[] = []; const deleted: string[] = [];
        for (const pub of ['', '&isPublished=false', '&isPublished=true']) {
          const list: any = await ct('GET', `/scheduler/v1/schedulers/${CT_SCHEDULER_ID}/shifts?startTime=${now - 86400}&endTime=${now + 90 * 86400}&limit=500${pub}`);
          for (const x of list?.data?.shifts ?? []) {
            if (!(/^\[QA readback\]/.test(String(x.title ?? '')) || /qa-readback-/.test(JSON.stringify(x.notes ?? '')))) continue;
            const id = String(x.id); if (found.includes(id)) continue; found.push(id);
            await deleteShift(id); deleted.push(id);
          }
        }
        const after: any = await ct('GET', `/scheduler/v1/schedulers/${CT_SCHEDULER_ID}/shifts?startTime=${now - 86400}&endTime=${now + 90 * 86400}&limit=500`);
        const remaining = (after?.data?.shifts ?? []).filter((x: any) => /^\[QA readback\]/.test(String(x.title ?? '')) || /qa-readback-/.test(JSON.stringify(x.notes ?? ''))).map((x: any) => String(x.id));
        await db.from('connecteam_readback').insert({ key: 'qa_sweep', payload: { found, deleted, remaining } });
        return jsonResponse({ ok: true, result: { found, deleted, remaining } });
      }
      case 'test_report_fields': {
        if (auth.ok && auth.kind !== 'service_role') return jsonResponse({ error: 'service_role_only' }, 403);
        return jsonResponse({ ok: true, result: await testReportFields(db, String(body.test_user_id ?? '')) });
      }
      case 'test_shift_notes': return jsonResponse({ ok: true, result: await testShiftNotes(db, body.test_user_id) });
      case 'register_webhooks': return jsonResponse({ ok: true, result: await registerWebhooks(db) });
      case 'move_visit': return jsonResponse({ok:true,result:await moveVisit(db,body.mirror_id,body.date,{admin:body.admin_override===true,reason:body.reason,actor:body.actor,skipConnecteam:body.skip_connecteam===true})});
      case 'skip_visit': return jsonResponse({ ok: true, result: await skipVisit(db, body.mirror_id) });
      case 'test_report': return jsonResponse({ ok: true, result: await testReport(db) });
      case 'test_member_notes': return jsonResponse({ok:true,result:await testMemberNotes(db)});
      case 'test_carwash': return jsonResponse({ ok: true, result: await testCarWash(db) });
      case 'list_shifts': { const { ct } = await import('../_shared/connecteam.ts'); return jsonResponse(await ct('GET', `/scheduler/v1/schedulers/20735999/shifts?startTime=${body.from}&endTime=${body.to}&limit=200`)); }
      case 'audit_matrix': { const r = await auditMatrix(db, body.test_user_id); await log(db, 'audit_matrix', (r as any).result?.pass ? 'success' : 'error', JSON.stringify(r).slice(0, 1900), { audit: r }); return jsonResponse({ ok: true, result: r }); }
      case 'audit_profile': return jsonResponse({ ok: true, result: await auditProfile(db, body.subscription_id) });
      case 'audit_cleanup_changes': return jsonResponse({ok:true,result:await cleanupMemberChangeAudit(db,body.subscription_id)});
      case 'audit_cleanup_shift': return jsonResponse({ok:true,result:await deleteQueuedFixtureShift(db,body.subscription_id,body.shift_id)});
      case 'audit_acceptance_start': return jsonResponse({ok:true,result:await startMemberChangeAcceptance(db,body.flow==='schedule'?'schedule':'size',['cleaning','lawn','detailing'].includes(body.service)?body.service:'cleaning',body.defer_connecteam===true)});
      case 'audit_acceptance_status': return jsonResponse({ok:true,result:await memberChangeAcceptanceStatus(db,body.run_id)});
      case 'audit_acceptance_tick': return jsonResponse({ok:true,result:await tickMemberChangeAcceptance(db,body.run_id,{sync:(id,skip)=>syncSubscription(db,id,{allowTest:true,skipConnecteam:skip===true}),syncVisit:id=>syncAuditVisit(db,id)})});
      case 'audit_acceptance_worker': {
        const now=new Date().toISOString();
        const {data:next,error}=await db.from('provider_acceptance_runs').select('id').in('status',['queued','waiting','running']).lte('next_run_at',now).or(`lease_expires_at.is.null,lease_expires_at.lte.${now}`).order('next_run_at').limit(1).maybeSingle();if(error)throw error;
        if(!next){await db.rpc('finish_provider_acceptance_worker');return jsonResponse({ok:true,result:{done:true}});}
        return jsonResponse({ok:true,result:await tickMemberChangeAcceptance(db,next.id,{sync:(id,skip)=>syncSubscription(db,id,{allowTest:true,skipConnecteam:skip===true}),syncVisit:id=>syncAuditVisit(db,id)})});
      }
      case 'audit_member_changes': return jsonResponse({ok:true,result:await auditMemberChanges(db,(id,skipConnecteam)=>syncSubscription(db,id,{allowTest:true,skipConnecteam:skipConnecteam===true}),(id,date,opts)=>moveVisit(db,id,date,opts),{service:['cleaning','lawn','detailing'].includes(body.service)?body.service:'cleaning',flow:body.flow==='schedule'?'schedule':'size',skipConnecteam:body.skip_connecteam===true})});
      case 'audit_onsite': return jsonResponse({ok:true,result:await auditOnsite(db)});
      case 'test_e2e': return jsonResponse({ ok: true, result: await testE2E(db) });
      case 'gql': return jsonResponse(await gql(db, body.query, body.variables ?? {}));
      default: return jsonResponse({ error: 'unknown action' }, 400);
    }
  } catch (e) {
    const msg = (e as Error).message;
    await log(db, body.action ?? 'jobber-sync', 'error', msg);
    if (!shouldAlertJobberAction(body.action)) return jsonResponse({ok:false,error:msg},500);
    if (e instanceof ConnecteamMissingKey) await alert(db, 'connecteam_key_missing', 'Connecteam key missing', 'Add CONNECTEAM_API_KEY so visits can become Connecteam shifts.', 'digest');
    // One alert per reset day, however many runs meet the spent limit.
    else if (isConnecteamQuotaError(e)) await alert(db, `connecteam_quota:${msg.match(/reset (\d{4}-\d{2}-\d{2})/)?.[1] ?? new Date().toISOString().slice(0, 10)}`, 'Connecteam daily call limit reached', `${body.action}: ${msg}`, 'digest');
    else await alert(db, `jobber_sync_crash:${body.action}:${new Date().toISOString().slice(0, 13)}`, `Jobber sync (${body.action}) failed`, msg, 'digest');
    return jsonResponse({ ok: false, error: msg }, 500);
  }
  });
}));
