import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
const bodySchema = z.object({full_name:z.string().trim().min(1).max(160),phone:z.string().trim().min(7).max(32),zip_answer:z.string().trim().max(160).optional(),services_answer:z.string().trim().max(500).optional(),form_name:z.string().trim().max(200).optional(),ad_name:z.string().trim().max(200).optional(),lead_id:z.string().trim().min(1).max(128),created_time:z.string().datetime({offset:true}).optional(),lang:z.enum(['en','es']).default('en'),contact_choice:z.enum(['text','call','online','none']).optional(),text_consent:z.boolean().optional(),consent_text:z.string().trim().max(1000).optional()});
const json = (x:unknown,status=200) => new Response(JSON.stringify(x),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
async function equal(a:string,b:string) { const h=async(s:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))); const [x,y]=await Promise.all([h(a),h(b)]); let d=0; for(let i=0;i<x.length;i++) d|=x[i]^y[i]; return d===0; }
export async function handleMetaLead(req:Request, secret:string|undefined, save:(args:Record<string,unknown>)=>Promise<{data:unknown,error:unknown}>) {
 if(req.method==='OPTIONS') return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST') return json({error:'method_not_allowed'},405);
 if(!secret) return json({error:'intake_not_configured'},503);
 if(!await equal(req.headers.get('x-lead-secret')??'',secret)) return json({error:'unauthorized'},401);
 const parsed=bodySchema.safeParse(await req.json().catch(()=>null));
 if(!parsed.success) return json({error:'validation_failed',fields:parsed.error.flatten().fieldErrors},400);
 const b=parsed.data; const digits=b.phone.replace(/\D/g,''); const phone=digits.length===10?`+1${digits}`:`+${digits}`;
 if(!/^\+[1-9]\d{6,14}$/.test(phone)) return json({error:'invalid_phone'},400);
 const [first,...last]=b.full_name.split(/\s+/);
 const {data,error}=await save({_lead_id:b.lead_id,_first:first,_last:last.join(' '),_phone:phone,_zip:b.zip_answer?.match(/\b\d{5}\b/)?.[0]??null,_lang:b.lang,_details:{zip_answer:b.zip_answer??'',services_answer:b.services_answer??'',form_name:b.form_name??'',ad_name:b.ad_name??'',created_time:b.created_time??null,...(b.contact_choice?{contact_choice:b.contact_choice}:{}),...(b.text_consent!==undefined?{text_consent:b.text_consent}:{}),...(b.consent_text?{consent_text:b.consent_text}:{})}});
 if(error) return json({error:'intake_save_failed'},500);
 return json(data);
}
