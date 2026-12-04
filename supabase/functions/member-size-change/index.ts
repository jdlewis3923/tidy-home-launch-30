import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { admin } from '../_shared/jobber.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { applyMemberSize } from '../_shared/member-size-change.ts';
const Body = z.union([
 z.object({action:z.literal('propose'),subscription_id:z.string().uuid(),service:z.enum(['cleaning','detailing']),size:z.number().int().min(1).max(5)}),
 z.object({action:z.literal('respond'),change_id:z.string().uuid(),accept:z.boolean()}),
 z.object({change_id:z.string().uuid()}),
 z.object({review_id:z.string().uuid()}),
]);
Deno.serve(async req => {
 const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 try{
  const parsed=Body.safeParse(await req.json());if(!parsed.success)return json({error:'invalid_body'},400);const b=parsed.data;
  const db=admin(),token=(req.headers.get('Authorization')??'').replace(/^Bearer\s+/i,'');
  const auth=await db.auth.getUser(token),privileged=await requireServiceOrAdmin(req);
  if(!auth.data.user&&!privileged.ok)return json({error:'unauthorized'},401);
  if('action' in b && b.action==='propose'){
   if(!privileged.ok)return json({error:'admin_required'},403);
   const {data:sub}=await db.from('subscriptions').select('*').eq('id',b.subscription_id).single();
   if(!sub || !['active','paused'].includes(sub.status))return json({error:'plan_not_active'},409);
   if(b.service==='detailing'&&b.size>3)return json({error:'invalid_vehicle_size'},400);
   if(b.service==='cleaning'&&b.size>=4&&!sub.is_test)return json({error:'estate_team_verification_required'},409);
   const old=(sub.plan_lines??[]).find((l:any)=>l.service===b.service);if(!old)return json({error:'service_missing'},409);
   const {data:catalog}=await db.from('stripe_catalog').select('lookup_key,cleaning_size,size,price_cents').eq('service_type',b.service).eq('active',true).eq('is_addon',false).eq('rate_card_version',sub.rate_card_version??1).eq('billing_period',sub.billing_period??'monthly');
   const price=catalog?.find((p:any)=>(b.service==='cleaning'?p.cleaning_size:p.size)===b.size&&(b.service==='detailing'||p.lookup_key?.includes(old.cadence)));
   if(!price?.lookup_key)return json({error:'rate_card_price_missing'},409);
   const monthly=sub.billing_period==='yearly'?Math.round(price.price_cents/10.8):price.price_cents;
   const {data:existing}=await db.from('member_size_changes').select('*').eq('subscription_id',sub.id).eq('service',b.service).in('status',['pending','confirmed']).maybeSingle();
   if(existing)return json({ok:true,proposal:existing});
   const {data:proposal,error}=await db.from('member_size_changes').insert({user_id:sub.user_id,subscription_id:sub.id,service:b.service,selected_size:old.size_tier,proposed_size:b.size,lookup_key:price.lookup_key,monthly_cents:monthly}).select('*').single();if(error)throw error;
   return json({ok:true,proposal});
  }
  const legacy='review_id' in b,table=legacy?'size_reviews':'member_size_changes',id=legacy?b.review_id:b.change_id;
  let {data:r}=await db.from(table).select('*').eq('id',id).single();
  if(!r || (!privileged.ok&&r.user_id!==auth.data.user?.id))return json({error:'not_found'},404);
  if('action' in b && b.action==='respond'){
   // Owner cannot manufacture member acceptance. Only the proposal's member can consent.
   if(r.user_id!==auth.data.user?.id)return json({error:'member_consent_required'},403);
   if(r.status==='pending'){
    const {error}=await db.from(table).update({status:b.accept?'confirmed':'declined',confirmed_at:new Date().toISOString()}).eq('id',id).eq('status','pending');if(error)throw error;
    r=(await db.from(table).select('*').eq('id',id).single()).data;
   }
   if(!b.accept)return json({ok:true,declined:true});
  }
  if(r.applied_at)return json({ok:true,already:true});
  if(r.status!==(legacy?'customer_confirmed':'confirmed') || !(legacy?r.customer_responded_at:r.confirmed_at))return json({error:'member_consent_required'},409);
  const {data:sub}=await db.from('subscriptions').select('*').eq('id',r.subscription_id).single();if(!sub)return json({error:'subscription_missing'},404);
  const service=r.service,size=legacy?r.observed_size:r.proposed_size;
  let lookup=r.lookup_key;
  if(legacy){
   const old=(sub.plan_lines??[]).find((l:any)=>l.service===service);if(!old)return json({error:'service_missing'},409);
   const {data:catalog}=await db.from('stripe_catalog').select('lookup_key,cleaning_size,size').eq('service_type',service).eq('active',true).eq('is_addon',false).eq('rate_card_version',sub.rate_card_version??1).eq('billing_period',sub.billing_period??'monthly');
   lookup=catalog?.find((p:any)=>(service==='cleaning'?p.cleaning_size:p.size)===size&&(service==='detailing'||p.lookup_key?.includes(old.cadence)))?.lookup_key;
  }
  if(!lookup)return json({error:'rate_card_price_missing'},409);
  try{
    const result=await applyMemberSize(db,sub,service,size,lookup,r.id,{skipConnecteam:sub.is_test===true&&req.headers.get('x-audit-skip-connecteam')==='true'});
   await db.from(table).update({applied_at:new Date().toISOString(),apply_error:null,...(!legacy?{status:'applied'}:{})}).eq('id',id);
   return json({ok:true,result});
  }catch(error){await db.from(table).update({apply_error:String(error)}).eq('id',id);throw error;}
 }catch(error){return json({error:String(error)},500);}
});
