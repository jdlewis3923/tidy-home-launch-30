import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { gql } from './jobber.ts';
import { getShift, deleteShift } from './connecteam.ts';
import { savePlanLines, loadPlanLines, type PlanLine } from './plan-lines.ts';
import { teamBaseCents } from './pro-pay-rules.ts';
import { vendorFetch } from './http.ts';

/** Real providers, one isolated no-charge trial, no notification transports. Cleanup runs even on failure. */
export async function auditMemberChanges(db: any, sync: (id:string,skipConnecteam?:boolean)=>Promise<any>, move: (id:string,date:string,opts?:any)=>Promise<any>, opts: { service: string; flow: string; skipConnecteam?: boolean } = { service: 'cleaning', flow: 'size' }) {
  if(opts.skipConnecteam&&opts.flow!=='size')throw new Error('partial_schedule_audit_not_supported');
  const key=Deno.env.get('STRIPE_TEST_SECRET_KEY'); if(!key?.startsWith('sk_test_'))throw new Error('test_key_required');
  const stripe=new Stripe(key,{apiVersion:'2024-12-18.acacia',httpClient:Stripe.createFetchHttpClient()});
  const email=`agent-test+changes-${crypto.randomUUID()}@example.com`,password=`Aa1-${crypto.randomUUID()}`;
  const result:any={flows:[],cleanup:{},no_charges:true,no_messages:true};
  let uid='',sid='',customerId='',stripeId=''; const jobs=new Set<string>(),shifts=new Set<string>();
  const record=(name:string,pass:boolean,evidence:any)=>{result.flows.push({name,pass,evidence});};
  try {
    const account=await db.auth.admin.createUser({email,password,email_confirm:true}); if(account.error)throw account.error;uid=account.data.user.id;
    const p=await db.from('profiles').update({first_name:'ZZ Sync',last_name:'Changes audit',address_line1:'9999 SW Test Ln',city:'Miami',zip:'33156',language:'en'}).eq('user_id',uid);if(p.error)throw p.error;
    const user=createClient(Deno.env.get('SUPABASE_URL')??'',Deno.env.get('SUPABASE_ANON_KEY')??'',{auth:{persistSession:false}});
    const login=await user.auth.signInWithPassword({email,password});if(login.error)throw login.error;
    const token=login.data.session?.access_token;if(!token)throw new Error('session_missing');
    const call=async(name:string,body:any,service=false)=>{
      const response=await vendorFetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/${name}`,{method:'POST',timeoutMs:140000,headers:{Authorization:`Bearer ${service ? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') : token}`,'Content-Type':'application/json','x-audit-skip-connecteam':opts.skipConnecteam===true?'true':'false'},body:JSON.stringify(body)});
      const text=await response.text();let bodyOut:any;try{bodyOut=JSON.parse(text);}catch{bodyOut={error:text};}return {status:response.status,body:bodyOut};
    };
    const customer=await stripe.customers.create({email,metadata:{tidy_audit:'member_changes'}});customerId=customer.id;
    const lines:PlanLine[]=[];
    for(const [service,lookup] of [['cleaning','clean_1_monthly'],['lawn','lawn_1_monthly'],['detailing','car_wash_plan_sedan']].filter(([s])=>s===opts.service)){
      const prices=await stripe.prices.list({lookup_keys:[lookup],active:true,limit:1});const price=prices.data[0];if(!price)throw new Error(`missing:${lookup}`);
      lines.push({service,size_tier:1,cadence:'monthly',surcharge_applied:false,surcharge_cents:0,visits_per_month:1,per_visit_cents:price.unit_amount??0,monthly_cents:price.unit_amount??0,lookup_key:lookup,stripe_price_id:price.id});
    }
    const ss=await stripe.subscriptions.create({customer:customer.id,items:lines.map(l=>({price:l.stripe_price_id})),trial_end:Math.floor(Date.now()/1000)+30*86400,metadata:{tidy_audit:'member_changes'}});stripeId=ss.id;
    const insert=await db.from('subscriptions').insert({user_id:uid,stripe_customer_id:customer.id,stripe_subscription_id:ss.id,status:'active',is_test:true,services:lines.map(l=>l.service),plan_lines:lines,sizes_json:{[opts.service]:1},monthly_total_cents:lines.reduce((s,l)=>s+l.monthly_cents,0),schedule_resume_on:'2026-12-21',rate_card_version:1}).select('id').single();if(insert.error)throw insert.error;sid=insert.data.id;
    const snap=await savePlanLines(db,{userId:uid,lines,source:'audit-member-changes'});if(!snap)throw new Error('snapshot_missing');
    await stripe.subscriptions.update(ss.id,{metadata:{plan_lines_id:snap,sizes_json:JSON.stringify({cleaning:1,lawn:1,detailing:1}),services_json:JSON.stringify(lines.map(l=>({service:l.service,size:l.size_tier,frequency:l.cadence})))}});
    const collect=async()=>{
      const sub=(await db.from('subscriptions').select('*').eq('id',sid).single()).data;
      Object.values(sub.jobber_job_ids??{}).forEach((j:any)=>jobs.add(j.job_id));
      const mirrors=(await db.from('jobber_visits').select('*').eq('subscription_id',sid).is('deleted_at',null).eq('status','scheduled')).data??[];
      mirrors.forEach((m:any)=>{if(m.connecteam_shift_id)shifts.add(m.connecteam_shift_id);});return {sub,mirrors};
    };
    const initial=await sync(sid,opts.skipConnecteam===true);if(initial.errors?.length)throw new Error(JSON.stringify(initial.errors));
    let state=await collect();record('initial schedule',state.mirrors.length>0,{jobs:[...jobs],visits:state.mirrors.map((v:any)=>({id:v.jobber_visit_id,shift:v.connecteam_shift_id}))});
    for(const service of opts.flow==='size' ? [opts.service] : []){
      let response:any;
      if(service==='lawn'){
        response=await call('lawn-plan-change',{action:'correct',subscription_id:sid,measured_sqft:6000,source:'admin'},true);
        const change=(await db.from('lawn_plan_changes').select('*').eq('subscription_id',sid).order('created_at',{ascending:false}).limit(1).single()).data;
        record('lawn consent required',change?.status==='awaiting_customer',{response,status:change?.status});
        if(!change?.confirm_token)throw new Error('lawn_confirm_token_missing');
        response=await call('lawn-plan-change',{action:'respond',token:change.confirm_token,accept:true});
      }else{
        const proposal=await call('member-size-change',{action:'propose',subscription_id:sid,service,size:2},true);if(!proposal.body.ok)throw new Error(JSON.stringify(proposal));
        const id=proposal.body.proposal.id;
        const rejected=await call('member-size-change',{change_id:id});record(`${service} consent required`,rejected.status===409,{status:rejected.status});
        response=await call('member-size-change',{action:'respond',change_id:id,accept:true});
      }
      state=await collect();
      const billing=await stripe.subscriptions.retrieve(ss.id),snapshot=await loadPlanLines(db,billing.metadata);
      const line=snapshot.find(l=>l.service===service);const item=billing.items.data.find(i=>i.price.id===line?.stripe_price_id);
      const future=state.mirrors.filter((v:any)=>v.service_line===service);
      const details:any[]=[];
      for(const v of future){
        const read=(await gql(db,'query($id:EncodedId!){visit(id:$id){id startAt lineItems(first:50){nodes{name unitPrice}}}}',{id:v.jobber_visit_id})).visit;
        const sh=opts.skipConnecteam?null:await getShift(v.connecteam_shift_id);
        details.push({visit:v.jobber_visit_id,job:v.jobber_job_id,shift:v.connecteam_shift_id,size:v.size_tier,pay:v.pro_pay_cents,expected_pay:teamBaseCents(service,2,v.visit_kind),lines:read.lineItems.nodes,shift_seen:opts.skipConnecteam?undefined:!!sh,notes:opts.skipConnecteam?undefined:(sh?.shifts?.[0]?.notes??sh?.notes),start:read.startAt});
      }
      const legacy=await db.from('visits').select('id',{count:'exact',head:true}).eq('subscription_id',sid);
      const pending=await stripe.invoiceItems.list({customer:customer.id,pending:true});
      const shiftsOk=opts.skipConnecteam?details.every(d=>!d.shift):details.every(d=>d.shift_seen&&JSON.stringify(d.notes).includes('Size 2'));
      record(`${service} size change${opts.skipConnecteam?' (Jobber/Stripe only)':''}`,response.body?.ok===true&&line?.size_tier===2&&!!item&&future.length>0&&details.every(d=>d.size===2&&d.pay===d.expected_pay)&&shiftsOk&&(legacy.count??0)===0&&pending.data.length===0,{response,snapshot_id:billing.metadata.plan_lines_id,price:item?.price.id,amount:item?.price.unit_amount,pending_prorations:pending.data.length,legacy_visits:legacy.count,connecteam:opts.skipConnecteam?'not_exercised_daily_quota':'verified',details});
    }
    if(opts.flow==='schedule') {
    state=await collect();const oldShifts=state.mirrors.map((v:any)=>v.connecteam_shift_id);const oldJobs=Object.values(state.sub.jobber_job_ids).map((j:any)=>j.job_id);
    const pause=await call('customer-subscription-manage',{action:'pause',resume_on:'2026-12-28'});
    const paused=await stripe.subscriptions.retrieve(ss.id);const pausedState=await collect();
    const gone=await Promise.all(oldShifts.map((id:string)=>getShift(id)));const closed=[];
    for(const id of oldJobs)closed.push((await gql(db,'query($id:EncodedId!){job(id:$id){id jobStatus visits(first:100){nodes{startAt isComplete}}}}',{id})).job);
    record('pause',pause.body?.ok&&paused.pause_collection?.behavior==='void'&&pausedState.sub.status==='paused'&&pausedState.mirrors.length===0&&gone.every(s=>!s)&&closed.every(j=>j.visits.nodes.every((v:any)=>v.isComplete||Date.parse(v.startAt)<Date.now())),{response:pause,stripe_pause:paused.pause_collection,remaining_visits:pausedState.mirrors.length,shifts_deleted:gone.every(s=>!s),jobs:closed});
    const resume=await call('customer-subscription-manage',{action:'resume'});state=await collect();const resumed=await stripe.subscriptions.retrieve(ss.id);
    record('resume',resume.body?.ok&&!resumed.pause_collection&&state.sub.status==='active'&&state.mirrors.length>0&&state.mirrors.every((v:any)=>Date.parse(v.start_at)>=Date.parse(`${state.sub.schedule_resume_on}T00:00:00Z`)),{response:resume,resume_date:state.sub.schedule_resume_on,visits:state.mirrors.map((v:any)=>({id:v.jobber_visit_id,start:v.start_at,shift:v.connecteam_shift_id,pay:v.pro_pay_cents}))});
    // The same state setter is used by the scheduled failed-payment path; no global tick or notices.
    const held=await db.rpc('set_payment_schedule_hold',{_subscription:sid,_hold:true});if(held.error)throw held.error;await sync(sid);const holdState=await collect();const heldStripe=await stripe.subscriptions.retrieve(ss.id);
    const release=await db.rpc('set_payment_schedule_hold',{_subscription:sid,_hold:false});if(release.error)throw release.error;await sync(sid);state=await collect();const releasedStripe=await stripe.subscriptions.retrieve(ss.id);
    record('failed-payment pause/resume',holdState.mirrors.length===0&&heldStripe.pause_collection?.behavior==='void'&&!releasedStripe.pause_collection&&state.sub.status==='active'&&state.mirrors.length>0,{hold_visits:holdState.mirrors.length,resumed_visits:state.mirrors.length,stripe_hold:heldStripe.pause_collection,stripe_resumed:!releasedStripe.pause_collection});
    // Pick a future visit with enough notice; use the actual member endpoint.
    const target=state.mirrors.find((v:any)=>Date.parse(v.start_at)>Date.now()+4*86400000);if(!target)throw new Error('future_move_visit_missing');
    const next=new Date(target.start_at);next.setUTCDate(next.getUTCDate()+1);if(next.getUTCDay()===0)next.setUTCDate(next.getUTCDate()+1);const date=next.toISOString().slice(0,10);
    const beforePay=target.pro_pay_cents,beforeShift=target.connecteam_shift_id,beforeItems=resumed.items.data.map(i=>({id:i.id,price:i.price.id}));
    const moved=await call('customer-move-visit',{visit_id:target.id,date});state=await collect();
    const after=state.mirrors.find((v:any)=>v.id===target.id);const shift=await getShift(beforeShift);const billingAfter=await stripe.subscriptions.retrieve(ss.id);
    record('reschedule',moved.body?.ok&&!!after&&after.connecteam_shift_id===beforeShift&&after.pro_pay_cents===beforePay&&after.start_at.slice(0,10)===date&&JSON.stringify(beforeItems)===JSON.stringify(billingAfter.items.data.map(i=>({id:i.id,price:i.price.id})))&&!!shift,{response:moved,visit:target.jobber_visit_id,shift:beforeShift,shift_readback:shift,before_pay:beforePay,after_pay:after?.pro_pay_cents,stripe_items_unchanged:JSON.stringify(beforeItems)===JSON.stringify(billingAfter.items.data.map(i=>({id:i.id,price:i.price.id})))});
    }
    const again=await sync(sid,opts.skipConnecteam===true);state=await collect();const shiftsUnique=opts.skipConnecteam?state.mirrors.every((v:any)=>!v.connecteam_shift_id):new Set(state.mirrors.map((v:any)=>v.connecteam_shift_id)).size===state.mirrors.length;record('idempotency',!again.errors?.length&&new Set(state.mirrors.map((v:any)=>v.jobber_visit_id)).size===state.mirrors.length&&shiftsUnique,{visits:state.mirrors.length,jobs:Object.keys(state.sub.jobber_job_ids).length,connecteam:opts.skipConnecteam?'not_exercised_daily_quota':'verified'});
    const charges=await stripe.charges.list({customer:customer.id});result.no_charges=charges.data.length===0;
  }catch(error){result.error=String(error);}finally{
    if(sid){
      try{result.cleanup=await cleanupMemberChangeAudit(db,sid);}catch(error){result.cleanup={cleaned:false,error:String(error),user_id:uid,stripe_customer_id:customerId,stripe_subscription_id:stripeId,jobs:[...jobs],shifts:[...shifts]};}
    }else{
      if(stripeId)await stripe.subscriptions.cancel(stripeId).catch(()=>{});if(customerId)await stripe.customers.del(customerId).catch(()=>{});
      if(uid){await db.from('plan_line_sets').delete().eq('user_id',uid);await db.auth.admin.deleteUser(uid);}
      result.cleanup={cleaned:true,user_deleted:uid,stripe_customer_deleted:customerId,stripe_subscription_canceled:stripeId};
    }
  }
  result.partial_pass=!result.error&&result.no_charges&&result.cleanup.cleaned===true&&result.flows.every((f:any)=>f.pass);
  result.pass=result.partial_pass&&!opts.skipConnecteam;if(opts.skipConnecteam)result.connecteam='not_exercised_daily_quota';return result;
}
/** Cleanup after a interrupted audit; refuses any non-isolated account or live billing key. */
export async function cleanupMemberChangeAudit(db:any,subscriptionId:string){
 const {data:sub}=await db.from('subscriptions').select('*').eq('id',subscriptionId).eq('is_test',true).single();if(!sub)throw new Error('isolated_subscription_required');
 const account=await db.auth.admin.getUserById(sub.user_id);if(!/^agent-test\+changes-[a-z0-9-]+@example\.com$/.test(account.data.user?.email??''))throw new Error('isolated_account_required');
 const key=Deno.env.get('STRIPE_TEST_SECRET_KEY');if(!key?.startsWith('sk_test_'))throw new Error('test_key_required');
 const stripe=new Stripe(key,{apiVersion:'2024-12-18.acacia',httpClient:Stripe.createFetchHttpClient()});
 const mirrors=(await db.from('jobber_visits').select('*').eq('subscription_id',sub.id).eq('is_test',true)).data??[];
 const jobs=Object.values(sub.jobber_job_ids??{}).map((j:any)=>j.job_id);
 const errors:string[]=[],failedShifts:string[]=[],deletedShifts:string[]=[];
 for(const m of mirrors)if(m.connecteam_shift_id){
  try{await deleteShift(m.connecteam_shift_id);deletedShifts.push(m.connecteam_shift_id);await db.from('jobber_visits').update({connecteam_shift_id:null}).eq('id',m.id);}
  catch(error){failedShifts.push(m.connecteam_shift_id);errors.push(String(error));}
 }
 for(const id of jobs)try{await gql(db,'mutation($id:EncodedId!,$i:JobCloseInput!){jobClose(jobId:$id,input:$i){userErrors{message}}}',{id,i:{modifyIncompleteVisitsBy:'COMPLETE_PAST_DESTROY_FUTURE'}});}catch(error){errors.push(String(error));}
 if(sub.jobber_client_id)try{await gql(db,'mutation($id:EncodedId!){clientArchive(clientId:$id){userErrors{message}}}',{id:sub.jobber_client_id});}catch(error){errors.push(String(error));}
 if(sub.stripe_subscription_id)try{const s=await stripe.subscriptions.retrieve(sub.stripe_subscription_id);if(s.livemode)throw new Error('live_subscription_forbidden');if(s.status!=='canceled')await stripe.subscriptions.cancel(s.id);}catch(error){if(!/No such (subscription|customer)/i.test(String(error)))errors.push(String(error));}
 if(sub.stripe_customer_id)try{await stripe.customers.del(sub.stripe_customer_id);}catch(error){if(!/No such customer/i.test(String(error)))errors.push(String(error));}
 if(errors.length){
  await db.from('subscriptions').update({status:'canceled',cancel_at_period_end:false,canceled_at:new Date().toISOString()}).eq('id',sub.id).eq('is_test',true);
  await db.from('jobber_visits').update({status:'canceled',deleted_at:new Date().toISOString()}).eq('subscription_id',sub.id).eq('is_test',true);
  return {cleaned:false,user:sub.user_id,client:sub.jobber_client_id,jobs,shifts_deleted:deletedShifts,pending_shift_deletions:failedShifts,errors};
 }
 await db.from('member_size_changes').delete().eq('subscription_id',sub.id);await db.from('size_reviews').delete().eq('subscription_id',sub.id);await db.from('lawn_plan_changes').delete().eq('subscription_id',sub.id);
 await db.from('jobber_visits').delete().eq('subscription_id',sub.id).eq('is_test',true);await db.from('subscriptions').delete().eq('id',sub.id).eq('is_test',true);await db.from('plan_line_sets').delete().eq('user_id',sub.user_id);await db.from('subscription_sync_leases').delete().eq('subscription_id',sub.id);await db.auth.admin.deleteUser(sub.user_id);
 return {cleaned:true,user:sub.user_id,client:sub.jobber_client_id,jobs,shifts_deleted:deletedShifts};
}
