import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { extractMap } from '../_shared/map-extract.ts';
import { mapActionPlan, parseMapLabels } from '../_shared/map-policy.ts';
import { mapDb, processMapMessage, type MapMessage } from '../_shared/map-worker.ts';
import { callerRequest, mapTextBack, wantsTextBack } from '../_shared/map-textback.ts';
import { spanishCallRequest } from '../_shared/owner-callback.ts';
import { extractFacts } from '../_shared/quote-facts.ts';

const Body=z.object({from:z.string().max(254),subject:z.string().max(500).default(''),body_text:z.string().min(1).max(12000),received_at:z.string().datetime(),message_id:z.string().min(1).max(250),channel:z.enum(['email','sms']).default('email'),test:z.boolean().default(false)});
const headers={...corsHeaders,'Access-Control-Allow-Headers':`${corsHeaders['Access-Control-Allow-Headers']}, x-map-secret`};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json'}});
function same(a:string,b:string){if(!a||a.length!==b.length)return false;let difference=0;for(let i=0;i<a.length;i++)difference|=a.charCodeAt(i)^b.charCodeAt(i);return difference===0;}
async function digest(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(x=>x.toString(16).padStart(2,'0')).join('');}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers});
 if(req.method!=='POST')return json({error:'POST required'},405);
 const secret=Deno.env.get('MAP_INTAKE_SECRET');if(!secret)return json({error:'MAP intake is not configured'},503);
 if(!same(req.headers.get('x-map-secret')??'',secret))return json({error:'Unauthorized'},401);
 const input=Body.safeParse(await req.json().catch(()=>null));if(!input.success)return json({error:'Invalid MAP message',fields:input.error.flatten().fieldErrors},400);
 const b=input.data,db=mapDb();const key=`${b.channel}:${b.message_id}`,hash=await digest(JSON.stringify([b.channel,b.from,b.subject,b.body_text,b.received_at]));
 const {data:existing,error:lookupError}=await db.from('map_messages').select('id').eq('message_key',key).maybeSingle();if(lookupError)return json({error:'Intake persistence unavailable'},503);if(existing)return json({ok:true,id:existing.id,duplicate:true});
 try{
  // Persist raw intake before inference, so provider deadlines can never lose
  // a call. The unique key also prevents duplicate extraction on retries.
  const labels=parseMapLabels(`${b.subject}\n${b.body_text}`);
  const {data:ingested,error}=await db.rpc('map_ingest',{_key:key,_hash:hash,_channel:b.channel,_received:b.received_at,_raw:b,_parsed:labels,_actions:[],_test:b.test});if(error||!ingested)return json({error:'Message could not be saved'},503);const data=ingested as {id:string;duplicate:boolean};
  if(data.duplicate)return json({ok:true,id:data.id,duplicate:true});
  const {error:pendingError}=await db.from('map_messages').update({status:'new',handled_at:null}).eq('id',data.id);if(pendingError)return json({error:'Intake status unavailable'},503);
  const rt=(globalThis as {EdgeRuntime?:{waitUntil(p:Promise<unknown>):void}}).EdgeRuntime;
  let textBack:unknown=null;
  const work=(async()=>{
   const parsed=await extractMap(`${b.subject}\n${b.body_text}`);
   const {data:contact,error:contactError}=parsed.email?await db.from('contacts').select('sms_marketing,email_marketing').ilike('email',parsed.email).eq('is_test',false).maybeSingle():{data:null,error:null};
   if(contactError)throw new Error('Consent unavailable');
   const actions=mapActionPlan(parsed,!!(contact?.sms_marketing||contact?.email_marketing));
   const {data:prepared,error:prepareError}=await db.rpc('map_prepare_message',{_id:data.id,_parsed:parsed,_actions:actions});if(prepareError||prepared!==true)throw new Error('MAP extraction persistence failed');
   await processMapMessage(db,data.id);
   // Caller asked for a text back: a personal reply to their own question (owner rule, Dec 28 2026).
   if(wantsTextBack(`${b.subject}\n${b.body_text}`)){const {data:msg}=await db.from('map_messages').select('*').eq('id',data.id).maybeSingle();if(msg)textBack=await mapTextBack(db,msg as MapMessage,`${b.subject}\n${b.body_text}`);}
   // Spanish sales caller Tidy cannot text (no permission, landline, no mobile): the owner calls back in Spanish.
   const noText=!textBack||['no_mobile','not_mobile','landline','opted_out'].includes(String((textBack as {reason?:string}).reason));
   if(parsed.language==='es'&&parsed.phone&&noText&&['SIGNUP','RESERVE'].includes(parsed.category)){const asked=callerRequest({parsed});await spanishCallRequest(db,{phone:parsed.phone,name:parsed.caller||null,zip:parsed.zip||null,asked:asked||'(not recorded)',facts:await extractFacts(Deno.env.get('LOVABLE_API_KEY')??'',`CUSTOMER: ${b.body_text}`),channel:'phone call',conversation_id:`map:${data.id}`,test:b.test});}
  })().catch(async()=>{await db.from('map_messages').update({status:'failed',error_message:'Extraction or action processing failed; raw call retained'}).eq('id',data.id);console.error('[map-intake] action processing failed; retained for review');});
  if(rt?.waitUntil&&!b.test)rt.waitUntil(work);else await work;
  return json({ok:true,id:data.id,duplicate:data.duplicate,...(b.test?{text_back:textBack}:{})},202);
 }catch{return json({error:'Intake failed; sender should retry the same message_id'},503);}
});