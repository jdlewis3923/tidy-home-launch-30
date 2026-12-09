// Receives the LinkedIn Zap's "posted" receipt. The per-attempt token in ?receipt= authorizes it; the URN/link write is atomic.
// Every rejected receipt is logged (reason + field names only) so a missing confirmation can be traced to its cause.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { normalizeLinkedinReceipt } from '../_shared/linkedin-contract.ts';
import { logIntegrationEvent } from '../_shared/integration-log.ts';
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
const reject=async(error:string,status:number,detail:string)=>{
 await logIntegrationEvent({source:'zapier',event:'linkedin_delivery_rejected',status:'error',error_message:`[${status}] ${detail}`.slice(0,480)}).catch(()=>{});
 return json({error},status);
};
async function readBody(req:Request):Promise<unknown>{
 const raw=await req.text().catch(()=>'' );
 if(raw.length>20000)return null;
 try{return JSON.parse(raw);}catch{/* Zapier can also send a form body */}
 try{const f=Object.fromEntries(new URLSearchParams(raw));return Object.keys(f).length?f:null;}catch{return null;}
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return json({error:'POST required'},405);
 const parsed=normalizeLinkedinReceipt(await readBody(req));
 if(!parsed.ok)return reject('Invalid delivery receipt',400,`${parsed.reason}; fields: ${parsed.fields.join(',')||'none'}`);
 const token=z.string().uuid().safeParse(new URL(req.url).searchParams.get('receipt'));
 if(!token.success)return reject('Invalid receipt authorization',403,`receipt token missing or malformed for post ${parsed.post_id}`);
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!url||!key)return json({error:'Configuration missing'},500);
 const sb=createClient(url,key,{auth:{persistSession:false}});
 const {error}=await sb.rpc('linkedin_confirm_receipt',{_post:parsed.post_id,_token:token.data,_urn:parsed.linkedin_urn,_url:parsed.linkedin_url});
 if(error)return reject(error.message,error.message.includes('authorization')?403:409,`${error.message} for post ${parsed.post_id}`);
 await logIntegrationEvent({source:'zapier',event:'linkedin_delivery_confirmed',status:'success'}).catch(()=>{});
 return json({confirmed:true,post_id:parsed.post_id,linkedin_url:parsed.linkedin_url});
});
