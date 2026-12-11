import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { EMAIL_GALLERY, EMAIL_GALLERY_META } from './catalog.ts';
import { sendBrevoEmail } from '../_shared/brevo-send.ts';
import { refreshEmailAssets } from '../_shared/email-brand.ts';
import { logEmail } from '../_shared/reservation-emails.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
const SAMPLES = ['brevo-41','brevo-42','brevo-44','brevo-64'];
Deno.serve(async req=>{
 const pre=handleCors(req);if(pre)return pre;
 const auth=await requireServiceOrAdmin(req);if(!auth.ok)return jsonResponse({error:auth.error},auth.status);
 if(req.method==='GET'){
  const id=new URL(req.url).searchParams.get('id');
  if(id){if(id.length>240)return jsonResponse({error:'invalid_id'},400);const template=EMAIL_GALLERY.find(t=>t.id===id);return template?jsonResponse({template:template.source?.startsWith('Paperwork')||template.source==='Owner report'?template:{...template,html:refreshEmailAssets(template.html)}}):jsonResponse({error:'not_found'},404);}
  return jsonResponse({meta:EMAIL_GALLERY_META,templates:EMAIL_GALLERY.map(({html,...t})=>t)});
 }
 if(req.method!=='POST')return jsonResponse({error:'method_not_allowed'},405);
 const body=await req.json().catch(()=>null);
 if(body?.action!=='owner_samples'||Object.keys(body).some(k=>k!=='action'))return jsonResponse({error:'invalid_request'},400);
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!url||!key)return jsonResponse({error:'unavailable'},503);
 const admin=createClient(url,key,{auth:{persistSession:false}});const results=[];
 for(const id of SAMPLES){
  const template=EMAIL_GALLERY.find(t=>t.id===id);if(!template)return jsonResponse({error:'sample_missing'},500);
  const label=`email-v2-owner-sample:${id}:20261202`;
  const {data:existing}=await admin.from('email_send_log').select('brevo_message_id').eq('triggered_by',label).eq('status','sent').limit(1).maybeSingle();
  if(existing?.brevo_message_id){results.push({id,messageId:existing.brevo_message_id,alreadySent:true});continue;}
  const result=await sendBrevoEmail({to:{email:'jdlewis3923@gmail.com',name:'Justin'},adminChannel:'test',marketing:false,subject:template.subject,htmlContent:template.html,label,idempotencyKey:label,tags:['email-v2-owner-sample']});
  await logEmail(admin,id,'jdlewis3923@gmail.com',template.subject,result,label);results.push({id,...result});
  if(!result.sent)return jsonResponse({error:'sample_send_failed',results},502);
 }
 return jsonResponse({ok:true,results});
});
