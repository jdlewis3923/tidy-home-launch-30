import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { gql } from './jobber.ts';
import { deleteShift, getShift } from './connecteam.ts';
import { loadPlanLines, savePlanLines, type PlanLine } from './plan-lines.ts';
import { teamBaseCents } from './pro-pay-rules.ts';
import { exponentialBackoffMs, ProviderThrottleError } from './provider-retry.ts';
import { acceptanceDue, acceptancePass, cleanupShiftPhase, connecteamReadback, SIZE_ACCEPTANCE_STEPS, SCHEDULE_ACCEPTANCE_STEPS } from './acceptance-checks.ts';
import { vendorFetch } from './http.ts';

const SIZE_STEPS = SIZE_ACCEPTANCE_STEPS;
const SCHEDULE_STEPS = SCHEDULE_ACCEPTANCE_STEPS;
const CLEANUP_STEPS = ['cleanup_shifts','cleanup_jobs','cleanup_client','cleanup_stripe_subscription','cleanup_stripe_customer','cleanup_local'];

type Callbacks = {
  sync: (subscriptionId: string, skipConnecteam?: boolean) => Promise<any>;
  syncVisit: (mirrorId: string) => Promise<any>;
};
type Run = { id:string; flow:'size'|'schedule'; service:'cleaning'|'lawn'|'detailing'; status:string; steps:any[]; state:any; evidence:any[]; current_step:number; next_run_at:string; last_error:string|null; lease_token?:string|null; lease_expires_at?:string|null };

const lookupFor = (service:string) => service==='cleaning'?'clean_1_monthly':service==='lawn'?'lawn_1_monthly':'car_wash_plan_sedan';
const sizeLookupFor = (service:string) => service==='cleaning'?'clean_2_monthly':service==='lawn'?'lawn_2_monthly':'car_wash_plan_suv';
const safeError = (error:unknown) => String(error instanceof Error?error.message:error).slice(0,1200);
const isDailyConnecteam = (error:unknown) => String(error).includes('connecteam_daily_limit_exceeded');

function publicRun(run:Run) {
  return { id:run.id, flow:run.flow, service:run.service, status:run.status, current_step:run.current_step,
    step:run.steps[run.current_step]?.name ?? 'done', next_run_at:run.next_run_at, last_error:run.last_error,
    pass:run.status==='complete'?run.state.pass===true:undefined, deferred:run.state.defer_connecteam===true,
    evidence:run.evidence, steps:run.steps.map(s=>({name:s.name,status:s.status,attempts:s.attempts,deferred:s.deferred===true})) };
}

export async function startMemberChangeAcceptance(db:any, flow:'size'|'schedule', service:'cleaning'|'lawn'|'detailing', deferConnecteam=false) {
  const wake=await db.rpc('ensure_provider_acceptance_worker');if(wake.error)throw wake.error;
  const names=[...(flow==='size'?SIZE_STEPS:SCHEDULE_STEPS),...CLEANUP_STEPS];
  const {data,error}=await db.from('provider_acceptance_runs').insert({flow,service,state:{defer_connecteam:deferConnecteam},steps:names.map(name=>({name,status:'pending',attempts:0}))}).select('*').single();
  if(error)throw error;return publicRun(data as Run);
}

export async function memberChangeAcceptanceStatus(db:any,id:string){
  const {data,error}=await db.from('provider_acceptance_runs').select('*').eq('id',id).single();if(error)throw error;return publicRun(data as Run);
}

async function callFunction(run:Run,name:string,body:any,service=false,skipConnecteam=true){
  const s=run.state;let token=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'';
  if(!service){
    const user=createClient(Deno.env.get('SUPABASE_URL')??'',Deno.env.get('SUPABASE_ANON_KEY')??'',{auth:{persistSession:false}});
    const login=await user.auth.signInWithPassword({email:s.email,password:s.password});if(login.error)throw login.error;token=login.data.session?.access_token??'';
  }
  const response=await vendorFetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/${name}`,{method:'POST',timeoutMs:140000,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json','x-audit-skip-connecteam':skipConnecteam?'true':'false'},body:JSON.stringify(body)});
  const text=await response.text();let parsed:any;try{parsed=JSON.parse(text);}catch{parsed={error:text.slice(0,500)};}
  return {status:response.status,body:parsed};
}

async function refresh(run:Run,db:any){
  const {data,error}=await db.from('jobber_visits').select('*').eq('subscription_id',run.state.sid).eq('is_test',true).order('start_at');if(error)throw error;
  const rows=data??[];const {data:sub}=await db.from('subscriptions').select('jobber_client_id,status').eq('id',run.state.sid).maybeSingle();run.state.clientId=sub?.jobber_client_id??run.state.clientId;run.state.subscriptionStatus=sub?.status;
  run.state.visits=rows.filter((v:any)=>!v.deleted_at&&v.status==='scheduled').map((v:any)=>({id:v.id,jobber_visit_id:v.jobber_visit_id,jobber_job_id:v.jobber_job_id,service_line:v.service_line,start_at:v.start_at,connecteam_shift_id:v.connecteam_shift_id,pro_pay_cents:v.pro_pay_cents,size_tier:v.size_tier,visit_kind:v.visit_kind}));
  run.state.all_shifts=[...new Set([...(run.state.all_shifts??[]),...rows.map((v:any)=>v.connecteam_shift_id).filter(Boolean)])];
  run.state.all_jobs=[...new Set([...(run.state.all_jobs??[]),...rows.map((v:any)=>v.jobber_job_id).filter(Boolean)])];
  return rows;
}
function stripeFor(run:Run){
  const key=Deno.env.get('STRIPE_TEST_SECRET_KEY');if(!key?.startsWith('sk_test_'))throw new Error('test_key_required');
  return new Stripe(key,{apiVersion:'2024-12-18.acacia',httpClient:Stripe.createFetchHttpClient()});
}
function cursor(run:Run){return Number(run.state.cursor??0);}
function evidence(run:Run,step:string,pass:boolean,details:any={},deferred=false){run.evidence.push({step,pass,deferred,details});}
function deferred(run:Run,name:string){if(!run.state.defer_connecteam)return false;evidence(run,name,false,{reason:'connecteam_daily_quota'},true);return true;}

async function execute(run:Run,db:any,cb:Callbacks,name:string){
  const s=run.state,stripe=stripeFor(run),i=cursor(run);
  if(name.includes('connecteam')&&deferred(run,name))return;
  switch(name){
    case 'account':{
      const email=`agent-test+changes-${crypto.randomUUID()}@example.com`,password=`Aa1-${crypto.randomUUID()}`;
      const {data,error}=await db.auth.admin.createUser({email,password,email_confirm:true});if(error)throw error;
      Object.assign(s,{uid:data.user.id,email,password});
      const p=await db.from('profiles').update({first_name:'ZZ Sync',last_name:'Changes audit',address_line1:'9999 SW Test Ln',city:'Miami',zip:'33156',language:'en'}).eq('user_id',s.uid);if(p.error)throw p.error;
      evidence(run,name,true,{user_id:s.uid});return;
    }
    case 'customer':{const c=await stripe.customers.create({email:s.email,metadata:{tidy_audit:'member_changes_queue'}});s.customerId=c.id;evidence(run,name,true,{customer_id:c.id,livemode:c.livemode});return;}
    case 'price':{const r=await stripe.prices.list({lookup_keys:[lookupFor(run.service)],active:true,limit:1});if(!r.data[0])throw new Error('test_price_missing');s.price={id:r.data[0].id,amount:r.data[0].unit_amount};evidence(run,name,true,s.price);return;}
    case 'trial':{const sub=await stripe.subscriptions.create({customer:s.customerId,items:[{price:s.price.id}],trial_end:Math.floor(Date.now()/1000)+30*86400,metadata:{tidy_audit:'member_changes_queue'}});s.stripeId=sub.id;evidence(run,name,true,{subscription_id:sub.id,status:sub.status});return;}
    case 'local_plan':{
      const line:PlanLine={service:run.service,size_tier:1,cadence:'monthly',surcharge_applied:false,surcharge_cents:0,visits_per_month:1,per_visit_cents:s.price.amount,monthly_cents:s.price.amount,lookup_key:lookupFor(run.service),stripe_price_id:s.price.id};s.lines=[line];
      const {data,error}=await db.from('subscriptions').insert({user_id:s.uid,stripe_customer_id:s.customerId,stripe_subscription_id:s.stripeId,status:'active',is_test:true,services:[run.service],plan_lines:[line],sizes_json:{[run.service]:1},monthly_total_cents:s.price.amount,schedule_resume_on:'2026-12-21',rate_card_version:1}).select('id').single();if(error)throw error;s.sid=data.id;
      const snapshot=await savePlanLines(db,{userId:s.uid,lines:[line],source:'audit-member-change-queue'});if(!snapshot)throw new Error('snapshot_missing');s.snapshotId=snapshot;evidence(run,name,true,{subscription_id:s.id,snapshot_id:snapshot});return;
    }
    case 'stripe_metadata':{await stripe.subscriptions.update(s.stripeId,{metadata:{plan_lines_id:s.snapshotId,sizes_json:JSON.stringify({[run.service]:1}),services_json:JSON.stringify(s.lines.map((l:PlanLine)=>({service:l.service,size:l.size_tier,frequency:l.cadence})))}});evidence(run,name,true,{snapshot_id:s.snapshotId});return;}
    case 'jobber_setup':{const out=await cb.sync(s.sid,true);if(out.errors?.length)throw new Error(JSON.stringify(out.errors));await refresh(run,db);if(!s.visits.length)throw new Error('future_visits_missing');evidence(run,name,true,{jobs:s.all_jobs,visits:s.visits.map((v:any)=>v.jobber_visit_id)});return;}
    case 'connecteam_setup':case 'connecteam_after_size':case 'connecteam_resume':case 'connecteam_release':{
      const visits=s.visits??[];if(i>=visits.length){s.cursor=0;evidence(run,name,true,{visits:visits.length});return;}
      await cb.syncVisit(visits[i].id);await refresh(run,db);s.cursor=i+1;return;
    }
    case 'propose':{
      if(run.service==='lawn'){
        const r=await callFunction(run,'lawn-plan-change',{action:'correct',subscription_id:s.sid,measured_sqft:6000,source:'admin'},true);if(r.status!==200||!r.body.ok)throw new Error(JSON.stringify(r.body));
        const {data}=await db.from('lawn_plan_changes').select('id,status,confirm_token').eq('subscription_id',s.sid).order('created_at',{ascending:false}).limit(1).single();s.changeId=data.id;s.confirmToken=data.confirm_token;s.consentRequired=data.status==='awaiting_customer';
      }else{
        const r=await callFunction(run,'member-size-change',{action:'propose',subscription_id:s.sid,service:run.service,size:2},true);if(r.status!==200||!r.body.ok)throw new Error(JSON.stringify(r.body));s.changeId=r.body.proposal.id;s.consentRequired=true;
      }
      evidence(run,name,s.consentRequired===true,{change_id:s.changeId});return;
    }
    case 'consent_guard':{if(run.service==='lawn'){evidence(run,name,s.consentRequired===true,{consent_required:s.consentRequired});return;}const r=await callFunction(run,'member-size-change',{change_id:s.changeId});evidence(run,name,r.status===409,{status:r.status});if(r.status!==409)throw new Error('size_applied_without_member_consent');return;}
    case 'apply_size':{
      const body=run.service==='lawn'?{action:'respond',token:s.confirmToken,accept:true}:{action:'respond',change_id:s.changeId,accept:true};
      const r=await callFunction(run,run.service==='lawn'?'lawn-plan-change':'member-size-change',body,false,false);if(r.status!==200||r.body.ok!==true)throw new Error(JSON.stringify(r.body));evidence(run,name,true,{response:r.body,automatic_connecteam:true});return;
    }
    case 'collect_after_size':case 'collect_resume':case 'collect_release':{await refresh(run,db);if(!s.visits.length)throw new Error('active_visits_missing');if(name==='collect_after_size')s.oldShifts=s.all_shifts.filter((id:string)=>!s.visits.some((v:any)=>v.connecteam_shift_id===id));evidence(run,name,true,{visits:s.visits.length});return;}
    case 'verify_stripe':{
      const sub=await stripe.subscriptions.retrieve(s.stripeId),snapshot=await loadPlanLines(db,sub.metadata),line=snapshot.find((l:PlanLine)=>l.service===run.service),item=sub.items.data.find(x=>x.price.id===line?.stripe_price_id);
      const expected=(await stripe.prices.list({lookup_keys:[sizeLookupFor(run.service)],active:true,limit:1})).data[0];
      const {data:local}=await db.from('subscriptions').select('plan_lines,sizes_json,monthly_total_cents').eq('id',s.sid).single();
      const localLine=(local?.plan_lines??[]).find((l:PlanLine)=>l.service===run.service);
      const sizes=JSON.parse(sub.metadata.sizes_json??'{}');
      const pass=line?.size_tier===2&&line.lookup_key===sizeLookupFor(run.service)&&line.stripe_price_id===expected?.id&&line.monthly_cents===expected?.unit_amount&&item?.price.id===expected?.id&&item.price.unit_amount===expected?.unit_amount&&Number(sizes[run.service])===2&&localLine?.size_tier===2&&localLine?.stripe_price_id===expected?.id&&localLine?.monthly_cents===expected?.unit_amount&&local?.monthly_total_cents===expected?.unit_amount;
      s.expectedJobberUnitPrice=(line?.per_visit_cents??0)/100;
      evidence(run,name,pass,{price_id:item?.price.id,amount:item?.price.unit_amount,expected_amount:expected?.unit_amount,snapshot_id:sub.metadata.plan_lines_id,local_size:localLine?.size_tier,local_amount:localLine?.monthly_cents});if(!pass)throw new Error('stripe_size_readback_failed');s.stripeItems=sub.items.data.map(x=>({id:x.id,price:x.price.id}));return;
    }
    case 'verify_jobber':{
      const visits=s.visits??[];if(i>=visits.length){s.cursor=0;evidence(run,name,true,{visits:visits.length});return;}const v=visits[i];
      const d=await gql(db,'query($id:EncodedId!){visit(id:$id){id startAt lineItems(first:50){nodes{name unitPrice}}}}',{id:v.jobber_visit_id});
      const lines=d.visit.lineItems.nodes,pass=lines.some((l:any)=>l.name.includes('Size 2')&&(run.service==='detailing'||Number(l.unitPrice)===s.expectedJobberUnitPrice));s.stepResults=[...(s.stepResults??[]),{visit:v.jobber_visit_id,pass,expected_unit_price:s.expectedJobberUnitPrice,lines}];s.cursor=i+1;
      if(!pass)throw new Error(`jobber_size_readback_failed:${v.jobber_visit_id}`);return;
    }
    case 'verify_connecteam':case 'verify_resume_connecteam':case 'verify_release_connecteam':{
      const visits=s.visits??[];if(i>=visits.length){s.cursor=0;evidence(run,name,true,{visits:visits.length});return;}const v=visits[i];if(!v.connecteam_shift_id)throw new Error(`shift_missing:${v.id}`);
      const {data:mirror}=await db.from('jobber_visits').select('raw').eq('id',v.id).single();
      const {data:addons,error:addonError}=await db.from('addon_attaches').select('addon_name,contractor_pay_cents').eq('jobber_visit_id',v.jobber_visit_id).is('removed_at',null);if(addonError)throw addonError;
      const names=(mirror?.raw?.lineItems?.nodes??[]).map((l:any)=>String(l.name));
      for(const a of addons??[])names.push(a.addon_name);
      const check=connecteamReadback(await getShift(v.connecteam_shift_id),{start_at:v.start_at,size:v.size_tier,pay:v.pro_pay_cents,expectedPay:teamBaseCents(run.service,v.size_tier,v.visit_kind),names});
      evidence(run,`${name}:${i}`,check.pass,{jobber_visit_id:v.jobber_visit_id,...check});
      if(!check.pass)throw new Error(`connecteam_readback_failed:${v.connecteam_shift_id}:${JSON.stringify(check.checks)}`);s.cursor=i+1;return;
    }
    case 'verify_proration':{const pending=await stripe.invoiceItems.list({customer:s.customerId,pending:true});evidence(run,name,pending.data.length===0,{pending_prorations:pending.data.length});if(pending.data.length)throw new Error('unexpected_proration');return;}
    case 'verify_no_orphans':{
      await refresh(run,db);const ids=s.visits.map((v:any)=>v.jobber_visit_id),shifts=s.visits.map((v:any)=>v.connecteam_shift_id).filter(Boolean);
      const legacy=await db.from('visits').select('id',{count:'exact',head:true}).eq('subscription_id',s.sid);
      const pass=new Set(ids).size===ids.length&&new Set(shifts).size===shifts.length&&(legacy.count??0)===0&&s.visits.every((v:any)=>run.flow!=='size'||(v.size_tier===2&&v.pro_pay_cents===teamBaseCents(run.service,2,v.visit_kind)));
      evidence(run,name,pass,{visits:ids.length,shifts:shifts.length,legacy_visits:legacy.count??0});if(!pass)throw new Error('duplicate_or_orphan_detected');return;
    }
    case 'verify_no_charges':{const charges=await stripe.charges.list({customer:s.customerId});evidence(run,name,charges.data.length===0,{charges:charges.data.length});if(charges.data.length)throw new Error('unexpected_test_charge');return;}
    case 'pause':{
      await refresh(run,db);s.oldJobs=[...s.all_jobs];s.oldShifts=[...s.all_shifts];s.pauseStripeItems=undefined;s.resumeOn=new Date(Date.now()+14*86400000).toLocaleDateString('en-CA',{timeZone:'America/New_York'});
      const r=await callFunction(run,'customer-subscription-manage',{action:'pause',resume_on:s.resumeOn},false,false);if(r.status!==200||!r.body.ok)throw new Error(JSON.stringify(r.body));await refresh(run,db);evidence(run,name,r.body.ok===true&&s.visits.length===0,{remaining_visits:s.visits.length,automatic_connecteam:true});return;
    }
    case 'verify_pause_stripe':case 'verify_hold_stripe':{const sub=await stripe.subscriptions.retrieve(s.stripeId);const {data:local}=await db.from('subscriptions').select('status,paused_until,pause_collection').eq('id',s.sid).single();const pass=sub.pause_collection?.behavior==='void'&&local?.status==='paused'&&local?.pause_collection==='void'&&(name==='verify_hold_stripe'||local?.paused_until?.slice(0,10)===s.resumeOn);evidence(run,name,pass,{pause_collection:sub.pause_collection,local_status:local?.status,paused_until:local?.paused_until,expected_resume:s.resumeOn});if(!pass)throw new Error('stripe_pause_missing');return;}
    case 'verify_pause_jobber':case 'verify_hold_jobber':{
      const jobs=s.oldJobs??[];if(i>=jobs.length){s.cursor=0;evidence(run,name,true,{jobs:jobs.length});return;}
      const d=await gql(db,'query($id:EncodedId!){job(id:$id){id visits(first:100){nodes{id startAt isComplete}}}}',{id:jobs[i]}),future=d.job.visits.nodes.filter((v:any)=>!v.isComplete&&Date.parse(v.startAt)>=Date.now());
      if(future.length)throw new Error(`future_jobber_visits_remain:${jobs[i]}`);s.cursor=i+1;return;
    }
    case 'verify_pause_connecteam':case 'verify_hold_connecteam':case 'verify_retired_connecteam':{
      const shifts=s.oldShifts??[];if(i>=shifts.length){s.cursor=0;evidence(run,name,true,{shifts:shifts.length});return;}const shift=await getShift(shifts[i]);if(shift)throw new Error(`shift_not_retired:${shifts[i]}`);evidence(run,`${name}:${i}`,true,{shift_id:shifts[i],absent:true});s.cursor=i+1;return;
    }
    case 'resume':{const r=await callFunction(run,'customer-subscription-manage',{action:'resume'},false,false);if(r.status!==200||!r.body.ok)throw new Error(JSON.stringify(r.body));await refresh(run,db);evidence(run,name,r.body.ok===true&&s.visits.length>0,{visits:s.visits.length,automatic_connecteam:true});return;}
    case 'verify_resume_stripe':case 'verify_release_stripe':{const sub=await stripe.subscriptions.retrieve(s.stripeId);const {data:local}=await db.from('subscriptions').select('status,paused_until,pause_collection,schedule_resume_on').eq('id',s.sid).single();const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'});const pass=!sub.pause_collection&&local?.status==='active'&&local?.pause_collection===null&&local?.paused_until===null&&(name==='verify_release_stripe'||local?.schedule_resume_on===today);s.stripeItems=sub.items.data.map(x=>({id:x.id,price:x.price.id}));evidence(run,name,pass,{pause_collection:sub.pause_collection,local_status:local?.status,paused_until:local?.paused_until,schedule_resume_on:local?.schedule_resume_on});if(!pass)throw new Error('stripe_collection_not_resumed');return;}
    case 'verify_resume_jobber':{
      const visits=s.visits??[];if(i>=visits.length){s.cursor=0;evidence(run,name,true,{visits:visits.length});return;}const v=visits[i],d=await gql(db,'query($id:EncodedId!){visit(id:$id){id startAt isComplete}}',{id:v.jobber_visit_id});
      if(!d.visit||d.visit.isComplete)throw new Error(`resumed_visit_missing:${v.jobber_visit_id}`);s.cursor=i+1;return;
    }
    case 'payment_hold':{const r=await db.rpc('set_payment_schedule_hold',{_subscription:s.sid,_hold:true});if(r.error)throw r.error;await refresh(run,db);s.oldJobs=[...s.all_jobs];s.oldShifts=[...s.all_shifts];evidence(run,name,true,{hold:true});return;}
    case 'payment_hold_sync':{const out=await cb.sync(s.sid,false);if(out.errors?.length)throw new Error(JSON.stringify(out.errors));await refresh(run,db);evidence(run,name,s.visits.length===0,{remaining_visits:s.visits.length,automatic_connecteam:true});return;}
    case 'payment_release':{const r=await db.rpc('set_payment_schedule_hold',{_subscription:s.sid,_hold:false});if(r.error)throw r.error;evidence(run,name,true,{hold:false});return;}
    case 'payment_release_sync':{const out=await cb.sync(s.sid,false);if(out.errors?.length)throw new Error(JSON.stringify(out.errors));await refresh(run,db);evidence(run,name,s.visits.length>0,{visits:s.visits.length,automatic_connecteam:true});return;}
    case 'prepare_move':{
      const target=s.visits.find((v:any)=>Date.parse(v.start_at)>Date.now()+4*86400000);if(!target)throw new Error('future_move_visit_missing');const next=new Date(target.start_at);next.setUTCDate(next.getUTCDate()+1);if(next.getUTCDay()===0)next.setUTCDate(next.getUTCDate()+1);
      s.move={mirror_id:target.id,jobber_visit_id:target.jobber_visit_id,date:next.toISOString().slice(0,10),before_pay:target.pro_pay_cents,before_shift:target.connecteam_shift_id};evidence(run,name,true,s.move);return;
    }
    case 'move_visit':{const r=await callFunction(run,'customer-move-visit',{visit_id:s.move.mirror_id,date:s.move.date},false,false);if(r.status!==200||!r.body.ok)throw new Error(JSON.stringify(r.body));await refresh(run,db);evidence(run,name,true,{response:r.body,automatic_connecteam:true});return;}
    case 'verify_move_stripe':{const sub=await stripe.subscriptions.retrieve(s.stripeId),items=sub.items.data.map(x=>({id:x.id,price:x.price.id})),pass=JSON.stringify(items)===JSON.stringify(s.stripeItems);evidence(run,name,pass,{unchanged:pass});if(!pass)throw new Error('reschedule_changed_billing');return;}
    case 'verify_move_jobber':{const d=await gql(db,'query($id:EncodedId!){visit(id:$id){id startAt}}',{id:s.move.jobber_visit_id}),pass=d.visit.startAt.slice(0,10)===s.move.date;evidence(run,name,pass,{start_at:d.visit.startAt,expected:s.move.date});if(!pass)throw new Error('jobber_move_readback_failed');return;}
    case 'verify_move_connecteam':{const v=s.visits.find((x:any)=>x.id===s.move.mirror_id);if(!v?.connecteam_shift_id)throw new Error('moved_shift_missing');const check=connecteamReadback(await getShift(v.connecteam_shift_id),{start_at:v.start_at,size:v.size_tier,pay:v.pro_pay_cents,expectedPay:s.move.before_pay,names:[]}),pass=check.pass&&v.connecteam_shift_id===s.move.before_shift&&new Date(check.start*1000).toISOString().slice(0,10)===s.move.date;evidence(run,name,pass,{...check,before_shift:s.move.before_shift,before_pay:s.move.before_pay});if(!pass)throw new Error('connecteam_move_readback_failed');return;}
    case 'cleanup_shifts':{
      const shifts=s.all_shifts??[],{index,verify}=cleanupShiftPhase(i);if(index>=shifts.length){s.cursor=0;evidence(run,name,true,{shifts:shifts.length});return;}const id=shifts[index];if(!verify){await deleteShift(id);await db.from('jobber_visits').update({connecteam_shift_id:null}).eq('subscription_id',s.sid).eq('connecteam_shift_id',id);}else{if(await getShift(id))throw new Error(`cleanup_shift_still_exists:${id}`);evidence(run,`${name}:${index}`,true,{shift_id:id,absent:true});}s.cursor=i+1;return;
    }
    case 'cleanup_jobs':{
      const jobs=s.all_jobs??[];if(i>=jobs.length){s.cursor=0;evidence(run,name,true,{jobs:jobs.length});return;}try{await gql(db,'mutation($id:EncodedId!,$i:JobCloseInput!){jobClose(jobId:$id,input:$i){userErrors{message}}}',{id:jobs[i],i:{modifyIncompleteVisitsBy:'COMPLETE_PAST_DESTROY_FUTURE'}});}catch(e){if(!/already|closed|not found/i.test(safeError(e)))throw e;}s.cursor=i+1;return;
    }
    case 'cleanup_client':{if(s.clientId){try{await gql(db,'mutation($id:EncodedId!){clientArchive(clientId:$id){userErrors{message}}}',{id:s.clientId});}catch(e){if(!/Already archived/i.test(safeError(e)))throw e;}}evidence(run,name,true,{client_id:s.clientId});return;}
    case 'cleanup_stripe_subscription':{if(s.stripeId)try{await stripe.subscriptions.cancel(s.stripeId);}catch(e){if(!/No such (subscription|customer)|canceled/i.test(safeError(e)))throw e;}evidence(run,name,true,{subscription_id:s.stripeId});return;}
    case 'cleanup_stripe_customer':{if(s.customerId)try{await stripe.customers.del(s.customerId);}catch(e){if(!/No such customer/i.test(safeError(e)))throw e;}evidence(run,name,true,{customer_id:s.customerId});return;}
    case 'cleanup_local':{
      if(s.sid){await db.from('member_size_changes').delete().eq('subscription_id',s.sid);await db.from('size_reviews').delete().eq('subscription_id',s.sid);await db.from('lawn_plan_changes').delete().eq('subscription_id',s.sid);await db.from('jobber_visits').delete().eq('subscription_id',s.sid).eq('is_test',true);await db.from('subscriptions').delete().eq('id',s.sid).eq('is_test',true);await db.from('subscription_sync_leases').delete().eq('subscription_id',s.sid);}
      if(s.uid){await db.from('plan_line_sets').delete().eq('user_id',s.uid);const removed=await db.auth.admin.deleteUser(s.uid);if(removed.error&&!/not found/i.test(removed.error.message))throw removed.error;}evidence(run,name,true,{user_id:s.uid,subscription_id:s.sid});delete s.email;delete s.password;s.cleaned=true;return;
    }
    default:throw new Error(`unknown_acceptance_step:${name}`);
  }
}

export async function tickMemberChangeAcceptance(db:any,id:string,cb:Callbacks){
  const loaded=await db.from('provider_acceptance_runs').select('*').eq('id',id).single();if(loaded.error)throw loaded.error;let run=loaded.data as Run;
  if(!acceptanceDue(run))return publicRun(run);
  if(run.status==='running'){
    let recover=db.from('provider_acceptance_runs').update({status:'queued',lease_token:null,lease_expires_at:null}).eq('id',id).eq('status','running').or(`lease_expires_at.is.null,lease_expires_at.lte.${new Date().toISOString()}`);
    recover=run.lease_token?recover.eq('lease_token',run.lease_token):recover.is('lease_token',null);
    const recovered=await recover.select('id').maybeSingle();if(recovered.error)throw recovered.error;if(!recovered.data)return publicRun(run);run.status='queued';
  }
  const lease=crypto.randomUUID(),claimed=await db.from('provider_acceptance_runs').update({status:'running',lease_token:lease,lease_expires_at:new Date(Date.now()+300000).toISOString(),updated_at:new Date().toISOString()}).eq('id',id).in('status',['queued','waiting']).select('*').single();
  if(claimed.error||!claimed.data)return publicRun(run);run=claimed.data as Run;
  const index=run.current_step,step=run.steps[index];if(!step){await db.from('provider_acceptance_runs').update({status:'complete',lease_token:null,lease_expires_at:null}).eq('id',id);return memberChangeAcceptanceStatus(db,id);}
  step.status='running';step.attempts=Number(step.attempts??0)+1;
  try{
    await execute(run,db,cb,step.name);
    const loop=run.state.cursor>0;
    if(loop){step.status='running';}else{step.status='done';run.current_step=index+1;}
    const finished=run.current_step>=run.steps.length;
    if(finished){run.state.pass=acceptancePass(run.evidence,run.state.cleaned,run.state.defer_connecteam);run.status='complete';}
    else run.status='queued';
    run.last_error=null;run.next_run_at=new Date(Date.now()+5000).toISOString();
  }catch(error){
    const transient=/timed out|sync_in_progress_retry|fetch failed/i.test(safeError(error));
    const wait=error instanceof ProviderThrottleError?error.retryAfterMs:isDailyConnecteam(error)?Math.max(1000,Date.parse('2026-12-05T00:00:00Z')-Date.now()):transient?exponentialBackoffMs(step.attempts):null;
    step.status=wait?'waiting':'failed';run.last_error=safeError(error);
    if(wait){run.status='waiting';run.next_run_at=new Date(Date.now()+Math.max(wait,exponentialBackoffMs(Math.min(step.attempts-1,5)))).toISOString();}
    else{
      evidence(run,step.name,false,{error:run.last_error});run.state.failure=run.last_error;
      const cleanup=run.steps.findIndex(s=>s.name==='cleanup_shifts');if(index<cleanup){run.current_step=cleanup;run.state.cursor=0;}run.status='queued';run.next_run_at=new Date(Date.now()+10000).toISOString();
    }
  }
  const saved=await db.from('provider_acceptance_runs').update({status:run.status,steps:run.steps,state:run.state,evidence:run.evidence,current_step:run.current_step,next_run_at:run.next_run_at,last_error:run.last_error,lease_token:null,lease_expires_at:null,updated_at:new Date().toISOString()}).eq('id',id).eq('lease_token',lease);if(saved.error)throw saved.error;
  return publicRun(run);
}

/** One shift deletion per request, restricted to the known isolated canceled fixture. */
export async function deleteQueuedFixtureShift(db:any,subscriptionId:string,shiftId:string){
  const {data:sub}=await db.from('subscriptions').select('id,user_id,status,is_test').eq('id',subscriptionId).eq('is_test',true).single();
  const account=await db.auth.admin.getUserById(sub.user_id);if(!/^agent-test\+changes-[a-z0-9-]+@example\.com$/.test(account.data.user?.email??''))throw new Error('isolated_account_required');
  const {data:visit}=await db.from('jobber_visits').select('id').eq('subscription_id',subscriptionId).eq('connecteam_shift_id',shiftId).eq('is_test',true).single();if(!visit)throw new Error('test_shift_not_found');
  await deleteShift(shiftId);await db.from('jobber_visits').update({connecteam_shift_id:null}).eq('id',visit.id);return {deleted:shiftId,visit_id:visit.id};
}
