// Owner-only, isolated test-account acceptance and cleanup. Never uses live Stripe.
import '../_shared/http.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { isIsolatedTestAccount } from '../_shared/stripe-mode.ts';
import * as bookNow from './book-now.ts';
import * as appreciation from './appreciation.ts';
const url = Deno.env.get('SUPABASE_URL') ?? '';
const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false, autoRefreshToken: false } });
const client = () => createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
const Input = z.object({ action: z.enum(['auth','money_start','money_advance','money_read','cleanup','cleanup_accounts','browser_fixture','browser_link','browser_inbox','booknow_prepare','booknow_visit_step','booknow_confirm_card','booknow_read','booknow_complete_visit','booknow_charge_run','booknow_cleanup','booknow_correction_probe','appreciation_start','appreciation_read','appreciation_cleanup','appreciation_db','appreciation_lc_start','appreciation_lc_end','appreciation_lc_restore','appreciation_lc_read','appreciation_lc_cleanup','appreciation_wh_start','appreciation_wh_step','appreciation_wh_read','appreciation_wh_advance']), clock_id: z.string().regex(/^clock_/).optional(), customer_id: z.string().regex(/^cus_/).optional(), subscription_id: z.string().regex(/^sub_/).optional(), user_id:z.string().uuid().optional(), link_type:z.enum(['recovery']).optional(), reservation_id:z.string().uuid().optional(), hours:z.number().min(0).max(100).optional(), rating:z.number().int().min(1).max(5).optional(), redo:z.boolean().optional() }).strict();
function check(error: any) { if (error) throw new Error(error.message ?? String(error)); }
async function authAudit() {
  const email = `agent-test+auth-${crypto.randomUUID()}@example.com`;
  const password = `Tidy-${crypto.randomUUID()}-aA1`;
  const nextPassword = `Tidy-${crypto.randomUUID()}-bB2`;
  let uid: string | undefined;
  const evidence: Record<string, any> = {};
  try {
    // generateLink creates a real signup and confirmation token, without sending email.
    const { data: link, error } = await db.auth.admin.generateLink({ type: 'signup', email, password }); check(error);
    uid = link.user?.id;
    if (!uid || !link.properties?.hashed_token) throw new Error('signup_link_missing');
    const c = client();
    const verified = await c.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: 'signup' }); check(verified.error);
    evidence.signup = { user_id: uid, confirmed: verified.data.user?.id === uid, email_sent: false };
    const expected = { first_name: 'Audit', last_name: 'Member', phone: '+12025550199', address_line1: '9999 SW Test Ln', city: 'Miami', zip: '33156', parking_notes: 'AUDIT side driveway', pets: 'AUDIT no pets', special_instructions: 'AUDIT use side door', preferred_day: 'Monday', preferred_time: '8–10 AM', language: 'es', sms_opt_in: false };
    const saved = await c.from('profiles').update(expected).eq('user_id', uid); check(saved.error);
    const granted = await c.rpc('set_photo_sharing_consent', { _granted: true, _language: 'en' }); check(granted.error);
    const revoked = await c.rpc('set_photo_sharing_consent', { _granted: false, _language: 'en' }); check(revoked.error);
    const { data: consent } = await db.from('user_consents').select('granted').eq('user_id', uid).eq('kind','photo_sharing').order('created_at');
    evidence.photo_consent = { granted_then_revoked: consent?.length === 2 && consent[0].granted && !consent[1].granted };
    check((await c.auth.signOut()).error);
    const login = await c.auth.signInWithPassword({ email, password }); check(login.error);
    const refresh = await c.auth.refreshSession(); check(refresh.error);
    if (!refresh.data.session) throw new Error('refresh_session_missing');
    const fresh = client(); check((await fresh.auth.setSession(refresh.data.session)).error);
    const { data: readback, error: readError } = await fresh.from('profiles').select('*').eq('user_id', uid).single(); check(readError);
    evidence.persistence = { logout_login: login.data.user?.id === uid, fresh_client: (await fresh.auth.getUser()).data.user?.id === uid, refreshed: !!refresh.data.session, fields: Object.fromEntries(Object.entries(expected).map(([k,v]) => [k, readback?.[k] === v])) };
    const recovery = await db.auth.admin.generateLink({ type: 'recovery', email }); check(recovery.error);
    const token = recovery.data.properties?.hashed_token;
    if (!token) throw new Error('recovery_token_missing');
    const reset = client(); check((await reset.auth.verifyOtp({ token_hash: token, type: 'recovery' })).error);
    check((await reset.auth.updateUser({ password: nextPassword })).error);
    const old = await client().auth.signInWithPassword({ email, password });
    const changed = await client().auth.signInWithPassword({ email, password: nextPassword });
    const used = await client().auth.verifyOtp({ token_hash: token, type: 'recovery' });
    evidence.password_reset = { old_password_rejected: !!old.error, new_password_works: changed.data.user?.id === uid, used_link_rejected: !!used.error, email_sent: false };
    // Real member email update initiates a confirmation. Reserved test recipients only.
    const newEmail = email.replace('@', '-changed@');
    const edit = await reset.auth.updateUser({ email: newEmail });
    evidence.email_change = { requested: !edit.error, error: edit.error?.message ?? null, confirmed: false };
    if (!edit.error) {
      let messages:any[]=[];
      for(let attempt=0;attempt<12;attempt++) {
        const read=await db.from('isolated_auth_audit_inbox').select('confirmation_url').in('recipient',[email,newEmail]).eq('action_type','email_change').order('created_at');
        messages=read.data??[];if(messages.length>=2)break;
        await new Promise(resolve=>setTimeout(resolve,1000));
      }
      evidence.email_change.original_links=messages.length;
      for(const message of messages??[]) {
        const response=await fetch(message.confirmation_url,{redirect:'manual'});
        const location=response.headers.get('location')??'';
        if(location.includes('error='))evidence.email_change.error='Original confirmation rejected';
      }
      const actual=await db.auth.admin.getUserById(uid);
      evidence.email_change.confirmed=actual.data.user?.email===newEmail;
      if(evidence.email_change.confirmed)evidence.email_change.error=null;

    }
    return evidence;
  } finally {
    if (uid) {
      check((await db.from('user_consents').delete().eq('user_id', uid)).error);
      await db.from('isolated_auth_audit_inbox').delete().in('recipient',[email,email.replace('@','-changed@')]);
      check((await db.auth.admin.deleteUser(uid)).error);
      evidence.cleanup = { user_id: uid, deleted: !(await db.auth.admin.getUserById(uid)).data.user };
    }
  }
}
function stripeTest() {
  const key = Deno.env.get('STRIPE_TEST_SECRET_KEY');
  if (!key || !key.startsWith('sk_test_')) throw new Error('test_key_missing_or_not_test');
  return new Stripe(key, { apiVersion: '2024-12-18.acacia', httpClient: Stripe.createFetchHttpClient() });
}
async function moneyStart(stripe: Stripe) {
  const keys = ['clean_1_monthly','lawn_1_monthly','car_wash_plan_sedan'];
  const { data: prices, error } = await db.from('stripe_catalog').select('canon_key,price_cents,stripe_price_id_test').in('canon_key',keys).eq('active',true); check(error);
  if (prices?.length !== 3 || prices.some(p => !p.stripe_price_id_test)) throw new Error('test_catalog_incomplete');
  const clock = await stripe.testHelpers.testClocks.create({ frozen_time: Math.floor(Date.now()/1000), name: 'Tidy isolated month audit' });
  try {
  const visa = await stripe.paymentMethods.create({type:'card',card:{token:'tok_visa'}});
  const customer = await stripe.customers.create({ email: `agent-test+month-${crypto.randomUUID()}@example.com`, name: 'ZZ Sync Customer Month', test_clock: clock.id, payment_method:visa.id, invoice_settings: { default_payment_method:visa.id }, metadata:{tidy_audit:'customer_month'} });
  const sub = await stripe.subscriptions.create({ customer:customer.id, items:prices.map(p=>({price:p.stripe_price_id_test as string,quantity:1})), default_payment_method:visa.id, metadata:{tidy_audit:'customer_month',founding_rate_locked:'true',rate_card_version:'1',audit_visa:visa.id}, expand:['latest_invoice'] });
  const invoice = sub.latest_invoice as Stripe.Invoice;
  await stripe.invoiceItems.create({ customer:customer.id, subscription:sub.id, amount:3900, currency:'usd',description:'AUDIT paid inside oven add-on' },{idempotencyKey:`audit-month:${customer.id}:addon`});
  await stripe.invoiceItems.create({ customer:customer.id, subscription:sub.id, amount:0,currency:'usd',description:'AUDIT monthly gift — member $0; Pro paid separately' },{idempotencyKey:`audit-month:${customer.id}:gift`});
  await stripe.customers.createBalanceTransaction(customer.id,{amount:-5000,currency:'usd',description:'AUDIT referral credit $50'},{idempotencyKey:`audit-month:${customer.id}:referral`});
  const failCard = await stripe.paymentMethods.create({type:'card',card:{token:'tok_chargeCustomerFail'}});
  const declined = await stripe.paymentMethods.attach(failCard.id,{customer:customer.id});
  await stripe.subscriptions.update(sub.id,{default_payment_method:declined.id});
  return { clock_id:clock.id,customer_id:customer.id,subscription_id:sub.id,first_invoice:{id:invoice.id,paid:invoice.amount_paid,expected:33300,status:invoice.status},next_period:sub.current_period_end,expected_renewal:32200,expected_total:65500,mode:'test' };
  } catch(e) { await stripe.testHelpers.testClocks.del(clock.id); throw e; }
}
async function moneyRead(stripe: Stripe, customerId: string, subId: string) {
  const customer = await stripe.customers.retrieve(customerId);
  if (customer.deleted || customer.livemode || customer.metadata.tidy_audit !== 'customer_month') throw new Error('not_audit_customer');
  const sub = await stripe.subscriptions.retrieve(subId);
  if (sub.customer !== customerId || sub.metadata.tidy_audit !== 'customer_month') throw new Error('foreign_subscription');
  const list = await stripe.invoices.list({customer:customerId,limit:20});
  const renewal = list.data.find(i => i.billing_reason==='subscription_cycle');
  const out:Record<string,unknown> = { invoices:list.data.map(i=>({id:i.id,status:i.status,due:i.amount_due,paid:i.amount_paid,attempted:i.attempted,attempt_count:i.attempt_count,reason:i.billing_reason})),mode:'test' };
  if (renewal && renewal.status==='draft') await stripe.invoices.finalizeInvoice(renewal.id);
  if (renewal && renewal.status==='open') {
    out.failed_attempt = renewal.attempt_count > 0 && renewal.amount_paid === 0;
    const paid = await stripe.invoices.pay(renewal.id,{payment_method:sub.metadata.audit_visa});
    out.retry = {id:paid.id,status:paid.status,paid:paid.amount_paid,expected:32200};
    out.lines = paid.lines.data.map(l=>({description:l.description,amount:l.amount}));
  }
  const final = await stripe.invoices.list({customer:customerId,limit:20});
  out.total_paid = final.data.reduce((s,i)=>s+i.amount_paid,0); out.expected_total=65500;
  return out;
}
async function cleanupAccounts(stripe: Stripe) {
  const {data:users,error}=await db.auth.admin.listUsers({page:1,perPage:1000});check(error);
  const isolated=users.users.filter(u=>isIsolatedTestAccount(u.email));
  const evidence:any[]=[];
  for(const u of isolated){
    const out:any={user_id:u.id,email:u.email,deleted:false,errors:[]};
    const {data:subs}=await db.from('subscriptions').select('id,is_test,stripe_customer_id,stripe_subscription_id,jobber_client_id').eq('user_id',u.id);
    if(subs?.some(s=>s.jobber_client_id)){out.errors.push('provider_client_requires_archive');evidence.push(out);continue;}
    for(const s of subs??[]){
      if(s.is_test!==true){out.errors.push('subscription_not_test');continue;}
      try {
        if(s.stripe_subscription_id){const sub=await stripe.subscriptions.retrieve(s.stripe_subscription_id);if(sub.status!=='canceled')await stripe.subscriptions.cancel(sub.id);}
        if(s.stripe_customer_id){const c=await stripe.customers.retrieve(s.stripe_customer_id);if(!c.deleted){if(!isIsolatedTestAccount(c.email)||c.livemode)throw new Error('stripe_customer_not_isolated');await stripe.customers.del(c.id);}}
        out.stripe_customer_deleted=s.stripe_customer_id;
      }catch(e){if(!String(e).includes('No such'))out.errors.push(String(e));}
    }
    if(out.errors.length){evidence.push(out);continue;}
    const direct=['addon_attach_tokens','addon_attaches','addon_sms_log','annual_refunds','band_reviews','car_wash_profiles','home_notes','invoices','lawn_plan_changes','member_asks','member_credits','member_guide_acceptances','member_notifications','member_visit_checkins','notification_preferences','plan_line_sets','push_subscriptions','redo_requests','sched_waitlist','size_reviews','sms_log','support_requests','user_consents'];
    for(const table of direct){const {error:de}=await db.from(table).delete().eq('user_id',u.id);if(de)out.errors.push(`${table}:${de.message}`);}
    for(const [table,col] of [['addon_requests','customer_id'],['entitlement_events','member_id'],['addon_entitlements','member_id'],['service_acknowledgments','member_id']]){const {error:de}=await db.from(table).delete().eq(col,u.id);if(de)out.errors.push(`${table}:${de.message}`);}
    // Immutable legal acceptance history is retained as audit evidence, never bypass its lock.
    out.immutable_acceptance_history_retained=true;
    const {data:rv}=await db.from('reservations').select('id').or(`user_id.eq.${u.id},email.eq.${u.email}`);
    if(rv?.length){await db.from('cleaning_walkthrough_slots').update({reservation_id:null,status:'open'}).in('reservation_id',rv.map(r=>r.id));await db.from('map_messages').update({reservation_id:null}).in('reservation_id',rv.map(r=>r.id));}
    await db.from('founding_grants').update({user_id:null,status:'cancelled'}).eq('user_id',u.id);
    for(const table of ['jobber_visits','visits','reservations','subscriptions']){const {error:de}=await db.from(table).delete().eq('user_id',u.id);if(de)out.errors.push(`${table}:${de.message}`);}
    if(u.email){const {error:de}=await db.from('reservations').delete().eq('email',u.email).eq('is_test_row',true);if(de)out.errors.push(`reservations:${de.message}`);}
    await db.from('isolated_auth_audit_inbox').delete().in('recipient',[u.email,u.email?.replace('-changed@','@'),u.email?.replace('@','-changed@')]);
    if(!out.errors.length){const deleted=await db.auth.admin.deleteUser(u.id);if(deleted.error)out.errors.push(deleted.error.message);out.deleted=!(await db.auth.admin.getUserById(u.id)).data.user;}
    evidence.push(out);
  }
  const clocks=await stripe.testHelpers.testClocks.list({limit:100});
  const removedClocks=[];
  for(const clock of clocks.data)if(clock.name==='Tidy isolated month audit'){await stripe.testHelpers.testClocks.del(clock.id);removedClocks.push(clock.id);}
  return {accounts:evidence,test_clocks_deleted:removedClocks,all_deleted:evidence.every(e=>e.deleted)};
}
Deno.serve(async req => {
  const pre=handleCors(req); if(pre)return pre;
  const auth=await requireServiceOrAdmin(req);if(!auth.ok)return jsonResponse({error:auth.error},auth.status);
  const parsed=Input.safeParse(await req.json().catch(()=>({})));if(!parsed.success)return jsonResponse({error:'invalid_body'},400);
  try {
    const b=parsed.data;
    if(b.action==='browser_fixture') {
      const email=`agent-test+browser-${crypto.randomUUID()}@example.com`;
      const password=`Tidy-${crypto.randomUUID()}-aA1`;
      const reservation=await db.from('reservations').insert({first_name:'Audit',last_name:'Browser',email,phone:'2025550199',services:['lawn'],street:'9999 SW Test Ln',city:'Miami',zip:'33156',preferred_day:'Monday',preferred_time:'morning',heard_from:'other',is_test_row:true,founding:false}).select('id').single();check(reservation.error);
      const made=await db.auth.admin.createUser({email,password,email_confirm:true});check(made.error);
      if(!made.data.user)throw new Error('fixture_missing');
      await db.from('profiles').update({first_name:'Audit',last_name:'Browser',address_line1:'9999 SW Test Ln',city:'Miami',zip:'33156',pets:'AUDIT pet record',language:'en',sms_opt_in:false}).eq('user_id',made.data.user.id);
      return jsonResponse({user_id:made.data.user.id,email,password,reservation_id:reservation.data?.id});
    }
    if(b.action==='browser_inbox' && b.user_id) {
      const u=await db.auth.admin.getUserById(b.user_id);check(u.error);
      if(!isIsolatedTestAccount(u.data.user?.email))throw new Error('not_isolated');
      const email=u.data.user?.email??'';
      const {data,error}=await db.from('isolated_auth_audit_inbox').select('recipient,action_type,confirmation_url').in('recipient',[email,email.replace('@','-changed@')]).order('created_at');check(error);
      return jsonResponse({messages:data});
    }
    if(b.action==='browser_link' && b.user_id && b.link_type) {
      const u=await db.auth.admin.getUserById(b.user_id);check(u.error);
      if(!isIsolatedTestAccount(u.data.user?.email))throw new Error('not_isolated');
      const email=u.data.user?.email;if(!email)throw new Error('email_missing');
      const newEmail=email.replace('@','-changed@');
      const link=await db.auth.admin.generateLink({type:b.link_type,email,...(b.link_type==='recovery'?{}:{newEmail}),options:{redirectTo:'https://jointidy.co/'+(b.link_type==='recovery'?'reset-password':'auth/confirm')}});check(link.error);
      return jsonResponse({token_hash:link.data.properties?.hashed_token,type:b.link_type==='recovery'?'recovery':'email_change',action_link:link.data.properties?.action_link,new_email:newEmail});
    }
    if(b.action==='auth')return jsonResponse({ok:true,evidence:await authAudit()});
    if(b.action==='booknow_prepare' && b.reservation_id)return jsonResponse({ok:true,...await bookNow.prepare(db,b.reservation_id)});
    if(b.action==='booknow_visit_step' && b.reservation_id && b.hours!==undefined)return jsonResponse({ok:true,...await bookNow.visitStep(db,b.reservation_id,b.hours)});
    if(b.action==='booknow_complete_visit' && b.user_id)return jsonResponse({ok:true,...await bookNow.completeVisit(db,b.user_id,b.rating,b.redo)});
    if(b.action==='booknow_charge_run' && b.user_id && b.hours!==undefined)return jsonResponse({ok:true,...await bookNow.chargeRun(db,b.user_id,b.hours)});
    const stripe=stripeTest();
    if(b.action==='booknow_confirm_card' && b.user_id && b.subscription_id)return jsonResponse({ok:true,...await bookNow.confirmCard(stripe,db,b.user_id,b.subscription_id)});
    if(b.action==='booknow_read' && b.user_id)return jsonResponse({ok:true,...await bookNow.read(stripe,db,b.user_id)});
    if(b.action==='appreciation_start')return jsonResponse({ok:true,...await appreciation.start(stripe,db)});
    if(b.action==='appreciation_read')return jsonResponse({ok:true,...await appreciation.read(stripe)});
    if(b.action==='appreciation_cleanup')return jsonResponse({ok:true,...await appreciation.cleanup(stripe)});
    if(b.action==='appreciation_wh_start')return jsonResponse({ok:true,...await appreciation.webhookStart(stripe,db)});
    if(b.action==='appreciation_wh_step')return jsonResponse({ok:true,...await appreciation.webhookStep(stripe,db)});
    if(b.action==='appreciation_wh_advance')return jsonResponse({ok:true,...await appreciation.webhookAdvance(stripe)});
    if(b.action==='appreciation_wh_read')return jsonResponse({ok:true,...await appreciation.webhookRead(stripe)});
    if(b.action==='appreciation_lc_start')return jsonResponse({ok:true,...await appreciation.lifecycleStart(stripe,db)});
    if(b.action==='appreciation_lc_end')return jsonResponse({ok:true,...await appreciation.lifecycleEnd(stripe)});
    if(b.action==='appreciation_lc_restore')return jsonResponse({ok:true,...await appreciation.lifecycleRestore(stripe)});
    if(b.action==='appreciation_lc_read')return jsonResponse({ok:true,...await appreciation.lifecycleRead(stripe)});
    if(b.action==='appreciation_lc_cleanup')return jsonResponse({ok:true,...await appreciation.lifecycleCleanup(stripe)});
    if(b.action==='appreciation_db')return jsonResponse({ok:true,...await appreciation.onePerMember(db)});
    if(b.action==='booknow_correction_probe')return jsonResponse({ok:true,...await bookNow.correctionProbe(stripe,db)});
    if(b.action==='booknow_cleanup'){const extras=await bookNow.cleanupExtras(db);const accounts=await cleanupAccounts(stripe);const {data:left}=await db.from('reservations').delete().eq('is_test_row',true).like('email','agent-test+booknow-%@example.com').select('id');return jsonResponse({ok:true,extras,accounts,bookings_deleted:left?.length??0});}
    if(b.action==='cleanup_accounts')return jsonResponse({ok:true,evidence:await cleanupAccounts(stripe)});
    if(b.action==='money_start')return jsonResponse({ok:true,evidence:await moneyStart(stripe)});
    if(b.action==='money_advance' && b.clock_id && b.subscription_id){
      const sub=await stripe.subscriptions.retrieve(b.subscription_id);
      if(sub.metadata.tidy_audit!=='customer_month'||sub.test_clock!==b.clock_id)throw new Error('not_audit_subscription');
      return jsonResponse({ok:true,clock:await stripe.testHelpers.testClocks.advance(b.clock_id,{frozen_time:sub.current_period_end+86400})});
    }
    if(b.action==='money_read' && b.customer_id && b.subscription_id)return jsonResponse({ok:true,evidence:await moneyRead(stripe,b.customer_id,b.subscription_id)});
    if(b.action==='cleanup' && b.clock_id){
      const clock=await stripe.testHelpers.testClocks.retrieve(b.clock_id);if(clock.name!=='Tidy isolated month audit')throw new Error('not_audit_clock');
      return jsonResponse({ok:true,deleted:await stripe.testHelpers.testClocks.del(b.clock_id)});
    }
    return jsonResponse({error:'missing_action_fields'},400);
  } catch(e){return jsonResponse({ok:false,error:e instanceof Error?e.message:String(e)},500);}
});