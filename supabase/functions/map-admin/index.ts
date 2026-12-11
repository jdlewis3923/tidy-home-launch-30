import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { mapDb, processMapMessage, maintainMap, mapSendingEnabled } from '../_shared/map-worker.ts';
import { parseMapLabels, mapActionPlan, normalizeMapPhone } from '../_shared/map-policy.ts';
import { mapLeadPreviews } from '../_shared/map-leads.ts';
const Command=z.discriminatedUnion('action',[
 z.object({action:z.literal('handled'),id:z.string().uuid()}),
 z.object({action:z.literal('signup'),id:z.string().uuid()}),
 z.object({action:z.literal('retry'),id:z.string().uuid()}),
 z.object({action:z.literal('simulate'),body_text:z.string().min(1).max(12000),message_id:z.string().min(1).max(200)}),
 z.object({action:z.literal('maintenance')}),
 z.object({action:z.literal('previews')}),
 z.object({action:z.literal('sender'),phone:z.string().max(40)}),
 z.object({action:z.literal('enabled'),enabled:z.boolean()}),
 z.object({action:z.literal('inventory'),source:z.enum(['zapier','outlook']),source_day:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),message_ids:z.array(z.string().min(1).max(250)).max(10000)})
]);
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 const auth=await requireServiceOrAdmin(req);if(!auth.ok)return json({error:auth.error},auth.status);
 const db=mapDb();
 try {
  if(req.method==='GET'){
   const params=new URL(req.url).searchParams,id=params.get('id');
   if(id&&!z.string().uuid().safeParse(id).success)return json({error:'Invalid message'},400);
   const q=db.from('map_messages').select('*').order('received_at',{ascending:false}).limit(200);
   const {data:messages,error}=id?await q.eq('id',id):await q;if(error)throw error;
   const {data:actions,error:actionError}=await db.from('map_actions').select('*').in('message_id',(messages??[]).map(m=>m.id));if(actionError)throw actionError;
   const {data:inventory,error:inventoryError}=await db.from('map_source_inventory').select('source,source_day,expected_count,checked_at,missing_ids,is_test').order('source_day',{ascending:false}).limit(10);if(inventoryError)throw inventoryError;
   const {data:waitRows,error:waitError}=await db.from('map_waitlist').select('zip,caller,phone,service,created_at').eq('is_test',false).order('created_at',{ascending:false}).limit(1000);if(waitError)throw waitError;
   const wait=(waitRows??[]) as {zip:string}[];const byZip:Record<string,number>={};for(const w of wait)byZip[w.zip]=(byZip[w.zip]??0)+1;
   const {data:senderRow}=await db.from('app_settings').select('value').eq('key','map_sms_sender').maybeSingle();
   const sender=Deno.env.get('MAP_SMS_SENDER')||(typeof senderRow?.value==='string'?senderRow.value:'');
   return json({messages,actions,inventory,enabled:await mapSendingEnabled(db),secret_set:!!Deno.env.get('MAP_INTAKE_SECRET'),sms_sender_set:!!sender,sms_sender:sender,waitlist:{total:(waitRows??[]).length,by_zip:Object.entries(byZip).map(([zip,count])=>({zip,count})).sort((a,b)=>b.count-a.count),recent:(waitRows??[]).slice(0,25)}});
  }
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  const input=Command.safeParse(await req.json().catch(()=>null));if(!input.success)return json({error:'Invalid action'},400);const b=input.data;
  if(b.action==='maintenance')return json({ok:true,...await maintainMap(db)});
  if(b.action==='previews')return json({ok:true,enabled:await mapSendingEnabled(db),previews:mapLeadPreviews()});
  if(b.action==='sender'){
   // The number MAP's texts come from. Not a secret: only texts from it are read as call messages.
   const phone=b.phone.trim()?normalizeMapPhone(b.phone):'';if(b.phone.trim()&&!phone)return json({error:'Enter a full phone number'},400);
   const {error}=await db.from('app_settings').upsert({key:'map_sms_sender',value:phone},{onConflict:'key'});if(error)throw error;return json({ok:true,sms_sender:phone});
  }
  if(b.action==='enabled'){
   if(b.enabled&&!Deno.env.get('MAP_INTAKE_SECRET'))return json({error:'Set MAP_INTAKE_SECRET before enabling replies'},409);
   const {error}=await db.from('app_settings').upsert({key:'map_auto_reply_enabled',value:b.enabled},{onConflict:'key'});if(error)throw error;return json({ok:true});
  }
  if(b.action==='inventory'){
   const ids=[...new Set(b.message_ids)];const {error}=await db.from('map_source_inventory').upsert({source:b.source,source_day:b.source_day,message_ids:ids,expected_count:ids.length,is_test:false,checked_at:null,missing_ids:null},{onConflict:'source,source_day,is_test'});if(error)throw error;return json({ok:true,count:ids.length});
  }
  if(b.action==='simulate'){
   const parsed=parseMapLabels(b.body_text);const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(b.body_text));const hash=Array.from(new Uint8Array(bytes)).map(x=>x.toString(16).padStart(2,'0')).join('');
   const {data,error}=await db.rpc('map_ingest',{_key:`test:${b.message_id}`,_hash:hash,_channel:'test',_received:new Date().toISOString(),_raw:{body_text:b.body_text},_parsed:parsed,_actions:mapActionPlan(parsed,false),_test:true});if(error)throw error;
   await processMapMessage(db,data.id);return json({ok:true,...data});
  }
  const {data:message,error:messageError}=await db.from('map_messages').select('id,is_test,parsed,category').eq('id',b.id).maybeSingle();if(messageError||!message)return json({error:'Message not found'},404);
  if(b.action==='handled'){const {error}=await db.from('map_messages').update({status:'auto_handled',handled_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',b.id);if(error)throw error;return json({ok:true});}
  if(b.action==='signup'){
   if(['PRO','SPAM'].includes(message.category))return json({error:'Signup replies cannot be sent to candidates or spam'},409);
   const p=message.parsed as {phone?:string;email?:string;zip?:string};
   const kind=['33156','33183','33186'].includes(p.zip??'')?'signup':'waitlist';
   const actions=[...(p.phone?[{channel:'sms',action_key:`sms:${kind}`,kind}]:[]),...(p.email?[{channel:'email',action_key:`email:${kind}`,kind}]:[])];
   if(!actions.length)return json({error:'No caller contact information'},409);
   const {error}=await db.from('map_actions').upsert(actions.map(a=>({...a,message_id:b.id})),{onConflict:'message_id,action_key',ignoreDuplicates:true});if(error)throw error;
  }
  // Retry only definite failures. Unknown acceptance never resets a claim.
  await processMapMessage(db,b.id);return json({ok:true});
 }catch{return json({error:'MAP action failed; history was retained'},500);}
});