import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { sendBrevoEmail } from './brevo-send.ts';
import { tidyEmailV2 } from './email-brand.ts';
import { escapeEmail } from './reservation-email-v2.ts';
import { vendorFetch } from './http.ts';
import { buildMapPlan, mapReply, type MapParsed, type MapPlanLine } from './map-policy.ts';
import { isMapLeadKind, isOutOfArea, isYesReply, mapLeadText, mapSmsGate, yesEligible, type MapLeadKind } from './map-leads.ts';
import { isWindowOpen } from './sms-window.ts';

export type MapDB = ReturnType<typeof createClient>;
export type MapMessage = {id:string;message_key:string;parsed:MapParsed;category:string;contact_id:string|null;member_id:string|null;reservation_id:string|null;lead_token:string;is_test:boolean;received_at:string;status:string};
type Action = {id:string;action_key:string;channel:string;kind:string;marketing:boolean;claim_token:string;attempts:number};
const site='https://jointidy.co';
export function mapDb(): MapDB {
 return createClient(Deno.env.get('SUPABASE_URL')??'',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'',{auth:{persistSession:false,autoRefreshToken:false}});
}
async function must<T extends {error:unknown}>(result:T):Promise<T>{if(result.error)throw new Error('MAP persistence unavailable');return result;}
export async function mapSendingEnabled(db:MapDB):Promise<boolean>{const {data,error}=await db.from('app_settings').select('value').eq('key','map_auto_reply_enabled').maybeSingle();return !error&&data?.value===true;}
async function callerReserved(db:MapDB,m:MapMessage):Promise<boolean>{
 const p=m.parsed;
 if(p.email){const {data,error}=await db.from('reservations').select('id').eq('is_test_row',m.is_test).ilike('email',p.email).neq('status','canceled').limit(1);if(error)throw new Error('Reservation stop check unavailable');if(data?.length)return true;}
 if(p.phone){const {data,error}=await db.from('reservations').select('id,phone').eq('is_test_row',m.is_test).neq('status','canceled');if(error)throw new Error('Reservation stop check unavailable');if(data?.some(r=>String(r.phone??'').replace(/\D/g,'')===p.phone.replace(/\D/g,'')))return true;}
 return false;
}
async function linkFor(db:MapDB,m:MapMessage,kind:string):Promise<string>{
 if(kind==='signup'||kind==='reminder'||kind==='followup'||kind==='plan_link') {const q=new URLSearchParams({src:'map',zip:m.parsed.zip,svc:m.parsed.service,lead:m.lead_token});return `${site}/founding?${q}`;}
 if(kind==='waitlist')return `${site}/founding?${new URLSearchParams({src:'map',zip:m.parsed.zip,waitlist:'1'})}`;
 if(kind==='apply')return `${site}/apply?src=map`;
 if(kind==='complaint'||kind==='yes_ack')return '';
 if(kind==='convert'){
  if(!m.reservation_id)throw new Error('No unique existing reservation matched; Justin must review');
  const {data,error}=await db.from('reservations').select('invite_token,status').eq('id',m.reservation_id).eq('is_test_row',m.is_test).maybeSingle();
  if(error||!data?.invite_token||!['reserved','invited'].includes(String(data.status)))throw new Error('Existing confirmation link unavailable; Justin must review');
  return `${site}/reserve/confirm/${encodeURIComponent(String(data.invite_token))}`;
 }
 if(!m.member_id)throw new Error('No unique member matched; Justin must review');
 return `${site}${kind==='billing'?'/billing':kind==='cancel'?'/account':'/dashboard/schedule'}`;
}
export async function mapOwnerAlert(db:MapDB,m:MapMessage,kind:string,note=''):Promise<void>{
 const urgent=kind==='urgent'||kind==='yes_urgent',yes=kind.startsWith('yes');
 const built=m.category==='RESERVE'||yes?buildMapPlan(m.parsed,m.category==='RESERVE'&&!yes):null;
 if(built&&!built.ok)note=`${note?note+' ':''}Cannot save the spot yet. Missing: ${built.missing.join(', ')}.`;
 if(yes)note=`The caller replied YES to the follow-up text. ${note}`;
 const draft=m.category==='PRO'?`\nDraft only — send from your phone: Thanks for calling Tidy. Apply here: ${site}/apply?src=map`:'';
 await must(await db.from('admin_alerts').upsert({alert_type:'map_call',level:urgent?'critical':'action',category:'operations',tier:urgent?'urgent':'digest',night_ok:urgent,title:`MAP: ${yes?'replied YES':m.category} — ${m.parsed.caller||'Unknown caller'}`.slice(0,200),body:`${note?note+'\n':''}${m.parsed.reason}\n${m.parsed.message}${draft}`.slice(0,5000),context:{map_message_id:m.id,phone:m.parsed.phone,email:m.parsed.email,confidence:m.parsed.confidence,actions:[{label:'Send signup link',url:`/admin/map-inbox?message=${m.id}&action=signup`},{label:'Mark handled',url:`/admin/map-inbox?message=${m.id}&action=handled`}]},action_label:'Open MAP call',action_url:`/admin/map-inbox?message=${m.id}`,dedupe_key:`map:${m.id}:owner:${yes?'yes':urgent?'urgent':'digest'}`},{onConflict:'dedupe_key',ignoreDuplicates:true}));
}
async function consent(db:MapDB,m:MapMessage,channel:string):Promise<{blocked:boolean;allowed:boolean}>{
 if(!m.contact_id){
  // No matched contact: a STOP stored against this number still blocks every text.
  if(channel!=='sms'||!m.parsed.phone)return {blocked:false,allowed:false};
  const {data,error}=await db.from('contacts').select('id').eq('phone',m.parsed.phone).eq('sms_stopped',true).limit(1);
  if(error)throw new Error('Caller consent check unavailable');
  return {blocked:!!data?.length,allowed:false};
 }
 const {data,error}=await db.from('contacts').select('sms_stopped,email_suppressed,sms_marketing,email_marketing').eq('id',m.contact_id).maybeSingle();
 if(error||!data)throw new Error('Caller consent check unavailable');
 return {blocked:channel==='sms'?data.sms_stopped===true:data.email_suppressed===true,allowed:channel==='sms'?data.sms_marketing===true:data.email_marketing===true};
}
/**
 * Saves the caller's founding spot as a phone sign-up through assisted-reservation (the owner's own door),
 * one per call. Returns the confirm link, or null when the caller did not give enough to save it.
 */
async function saveSpot(db:MapDB,m:MapMessage,requireYes:boolean):Promise<{url:string;lines:MapPlanLine[]}|null>{
 const built=buildMapPlan(m.parsed,requireYes);if(!built.ok)return null;
 const response=await vendorFetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/assisted-reservation`,{method:'POST',headers:{Authorization:`Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,'Content-Type':'application/json'},body:JSON.stringify({action:'create',src:'map',map_message_id:m.id,payload:built.payload,text_ok:true,is_test:m.is_test})});
 const out=await response.json().catch(()=>({}));
 if(!response.ok||!out?.ok||typeof out.url!=='string')throw new Error('Phone sign-up could not be saved; the owner must review');
 return {url:out.url,lines:built.lines};
}
/** Bookkeeping that never contacts anyone, so it runs even while replies are off. */
async function recordMapLead(db:MapDB,m:MapMessage):Promise<void>{
 if(isOutOfArea(m.parsed))await must(await db.from('map_waitlist').upsert({message_id:m.id,caller:m.parsed.caller,phone:m.parsed.phone,zip:m.parsed.zip,service:(m.parsed.services??[]).join(',')||m.parsed.service,lang:m.parsed.language,is_test:m.is_test},{onConflict:'message_id',ignoreDuplicates:true}));
 else if(m.category==='RESERVE'){const built=buildMapPlan(m.parsed);if(!built.ok)await must(await db.from('map_messages').update({error_message:`Not reserved. Missing: ${built.missing.join(', ')}`.slice(0,500)}).eq('id',m.id).is('error_message',null));}
}
/** A YES reply to the follow-up text: save the spot when we have enough, otherwise acknowledge and alert the owner. */
export async function handleMapYes(db:MapDB,phone:string,body:string):Promise<boolean>{
 if(!isYesReply(body)||!await mapSendingEnabled(db))return false;
 const {data,error}=await db.from('map_messages').select('*').eq('is_test',false).eq('parsed->>phone',phone).in('category',['SIGNUP','RESERVE']).gte('received_at',new Date(Date.now()-7*86400000).toISOString()).order('received_at',{ascending:false}).limit(1);
 if(error||!data?.length)return false;
 const m=data[0] as unknown as MapMessage;
 const {data:actions,error:actionError}=await db.from('map_actions').select('channel,kind,state').eq('message_id',m.id);
 if(actionError||!yesEligible((actions??[]) as {channel:string;kind:string;state:string}[]))return false;
 const ready=buildMapPlan(m.parsed,false).ok;
 await must(await db.from('map_actions').upsert([{message_id:m.id,action_key:'sms:reserve_yes',channel:'sms',kind:'reserve_yes'},{message_id:m.id,action_key:'owner:yes',channel:'owner',kind:ready?'digest':'urgent'}],{onConflict:'message_id,action_key',ignoreDuplicates:true}));
 await processMapMessage(db,m.id);return true;
}
export async function processMapMessage(db:MapDB,id:string):Promise<void>{
 const {data:raw,error}=await db.from('map_messages').select('*').eq('id',id).maybeSingle();if(error||!raw)throw new Error('MAP message unavailable');
 const m=raw as MapMessage;
 await recordMapLead(db,m);
 const enabled=await mapSendingEnabled(db);
 if(!m.is_test&&!enabled)return;
 const {data:actions,error:readError}=await db.from('map_actions').select('id').eq('message_id',id).in('state',['pending','failed']).lte('due_at',new Date().toISOString()).order('created_at');if(readError)throw new Error('MAP actions unavailable');
 for(const row of actions??[]){
  const {data:claimed,error:claimError}=await db.rpc('map_claim_action',{_id:row.id});if(claimError)throw new Error('MAP claim unavailable');if(!claimed)continue;
  const a=claimed as Action;let state='accepted',provider:string|null=null,errorText:string|null=null;let result:Record<string,unknown>={};
  try {
   if(m.is_test){
    // Test rows show exactly what a real caller would get; nothing is sent and no sign-up is created.
    state='simulated';result={test:true,would_do:a.action_key};
    if(a.channel==='sms'){const built=buildMapPlan(m.parsed,a.kind!=='reserve_yes');const lead:string=['reserve','reserve_yes'].includes(a.kind)?(built.ok?'reserve':a.kind==='reserve'?'plan_link':'yes_ack'):a.kind;
     if(isMapLeadKind(lead))result={...result,would_text:mapLeadText(lead,m.parsed,lead==='reserve'?'https://jointidy.co/reserve/confirm/phone/test':lead==='waitlist'||lead==='yes_ack'?'':await linkFor(db,m,'plan_link'),built.ok?built.lines:[])};}
   }
   else if(a.channel==='owner'){await mapOwnerAlert(db,m,a.action_key==='owner:yes'?(a.kind==='urgent'?'yes_urgent':'yes'):a.kind);result={alert_recorded:true};}
   else if(a.channel==='issue'){
    await must(await db.from('map_issues').upsert({message_id:id,member_id:m.member_id,reservation_id:m.reservation_id,kind:'complaint',description:m.parsed.message,is_test:false},{onConflict:'message_id',ignoreDuplicates:true}));result={issue_recorded:true};
   } else {
    if(a.marketing&&await callerReserved(db,m)){state='canceled';result={reserved:true};}
    else {
     const permission=await consent(db,m,a.channel);
     const {data:isCandidate,error:candidateError}=m.parsed.phone?await db.rpc('is_candidate_phone',{_phone:m.parsed.phone}):{data:false,error:null};
     if(candidateError)throw new Error('Candidate protection check unavailable');
     const gate=a.channel==='sms'?mapSmsGate({isTest:false,enabled,stopped:permission.blocked,candidate:isCandidate===true,category:m.category,marketing:a.marketing,marketingAllowed:permission.allowed,windowOpen:isWindowOpen(new Date())}):null;
     if(permission.blocked||(a.marketing&&!permission.allowed)||(gate&&gate!=='send'&&gate!=='queue')){state='canceled';result={suppressed:true,gate};}
     else {
      // Saving the spot comes first, so the text can only promise what exists.
      const saved=a.channel==='sms'&&['reserve','reserve_yes'].includes(a.kind)?await saveSpot(db,m,a.kind==='reserve'):null;
      const lead:string=saved?'reserve':a.kind==='reserve'?'plan_link':a.kind==='reserve_yes'?'yes_ack':a.kind;
      const url=saved?saved.url:lead==='waitlist'&&a.channel==='sms'?'':await linkFor(db,m,lead),reply=mapReply(a.kind,url,m.parsed.language==='es');const key=`map:${id}:${a.action_key}`;
      const smsBody=isMapLeadKind(lead)?mapLeadText(lead as MapLeadKind,m.parsed,url,saved?.lines??[]):`${reply.text}\n${m.parsed.language==='es'?'Responde STOP para dejar de recibir mensajes.':'Reply STOP to opt out'}`;
      if(a.channel==='email'){
       const sent=await sendBrevoEmail({to:m.parsed.email,marketing:a.marketing,subject:reply.subject,htmlContent:tidyEmailV2({ member: true,lang:m.parsed.language,heading:reply.subject,bodyHtml:`<p>${escapeEmail(reply.text)}</p>`,ctaUrl:url||undefined,ctaLabel:reply.label,artTopic:m.parsed.service}),idempotencyKey:key,label:'map-reply',messagePurpose:'customer_transactional'});
       provider=sent.messageId??null;result={sent:sent.sent,reason:sent.reason,alreadySent:sent.alreadySent};
       if(!sent.sent){state=sent.reason==='blacklisted'?'canceled':sent.reason==='delivery_pending'||sent.reason==='network_error'||sent.reason==='delivery_tracking_error'?'uncertain':'failed';errorText=sent.reason??'Email not accepted';}
      }else{
       const response=await vendorFetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/send-twilio-sms`,{method:'POST',headers:{Authorization:`Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,'Content-Type':'application/json'},body:JSON.stringify({to_phone_e164:m.parsed.phone,body:smsBody,idempotency_key:key,template_name:`map-${lead}`,triggered_by:'map-intake',message_purpose:'customer_transactional'})});
       const sent=await response.json().catch(()=>({}));provider=sent.message_sid??null;result={...sent,text_kind:lead,gate};
       if(sent.queued)state='queued';else if(sent.reason==='duplicate_idempotency_key'){state='accepted';result={already_accepted:true};}else if(sent.skipped)state='canceled';else if(sent.sent!==true&&sent.alreadySent!==true){state=response.status>=500?'uncertain':'failed';errorText='Text not accepted';}
      }
     }
    }
   }
  } catch(e){state='uncertain';errorText=e instanceof Error?e.message:'Action outcome unknown';if(!m.is_test)await mapOwnerAlert(db,m,'urgent').catch(()=>{});}
  const {data:finished,error:finishError}=await db.rpc('map_finish_action',{_id:a.id,_token:a.claim_token,_state:state,_provider:provider,_error:errorText,_result:result});
  if(finishError||finished!==true)throw new Error('MAP action result not saved');
 }
}
export async function maintainMap(db:MapDB):Promise<{checked:number;pending:number}>{
 if(!await mapSendingEnabled(db))return {checked:0,pending:0};
 const now=new Date(),cutoff=new Date(now.getTime()-15*60000).toISOString();
 // Never retry a worker that might have sent before stopping.
 await must(await db.from('map_actions').update({state:'uncertain',error_message:'Worker ended without a receipt'}).eq('state','claimed').lt('claimed_at',cutoff));
 const {data:due,error}=await db.from('map_actions').select('message_id').in('state',['pending','failed']).lte('due_at',now.toISOString()).limit(100);if(error)throw new Error('MAP retry read failed');
 const messageIds=(due??[]).map(a=>a.message_id).filter((value):value is string=>typeof value==='string');
 for(const id of [...new Set(messageIds)])await processMapMessage(db,id);
 const {data:stale,error:staleError}=await db.from('map_messages').select('*').eq('is_test',false).in('status',['new','failed']).lt('created_at',cutoff).limit(100);if(staleError)throw new Error('MAP stale check failed');
 for(const m of stale??[])await mapOwnerAlert(db,m as MapMessage,'urgent');
 const {data:inventory,error:inventoryError}=await db.from('map_source_inventory').select('*').eq('is_test',false).is('checked_at',null).lt('source_day',now.toISOString().slice(0,10));if(inventoryError)throw new Error('MAP source inventory unavailable');
 for(const source of inventory??[]){
  const ids=Array.isArray(source.message_ids)?source.message_ids.filter((x:unknown):x is string=>typeof x==='string'):[];
  const {data:found,error:foundError}=await db.from('map_messages').select('message_key').eq('channel','email').eq('is_test',false).in('message_key',ids.map(id=>`email:${id}`));if(foundError)throw new Error('MAP source reconciliation unavailable');
  const have=new Set((found??[]).map(m=>m.message_key));const missing=ids.filter(id=>!have.has(`email:${id}`));
  await must(await db.from('map_source_inventory').update({checked_at:now.toISOString(),missing_ids:missing}).eq('source',String(source.source)).eq('source_day',String(source.source_day)).eq('is_test',false));
  if(missing.length)await must(await db.from('admin_alerts').upsert({alert_type:'map_reconciliation',level:'critical',category:'operations',tier:'urgent',title:`MAP intake mismatch: ${missing.length} missing`,body:`Source ${source.source}, ${source.source_day}: ${source.expected_count} received emails, ${ids.length-missing.length} rows matched.`,action_url:'/admin/map-inbox',dedupe_key:`map:reconcile:${source.source}:${source.source_day}`},{onConflict:'dedupe_key',ignoreDuplicates:true}));
 }
 return {checked:(due??[]).length,pending:(stale??[]).length};
}