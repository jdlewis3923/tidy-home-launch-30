import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { mapDb } from '../_shared/map-worker.ts';
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return json({error:'POST required'},405);
 const input=z.object({token:z.string().regex(/^[a-f0-9]{48}$/)}).safeParse(await req.json().catch(()=>null));if(!input.success)return json({error:'Invalid link'},400);
 const db=mapDb();const {data,error}=await db.from('map_messages').select('parsed,is_test').eq('lead_token',input.data.token).gt('token_expires_at',new Date().toISOString()).maybeSingle();
 if(error||!data)return json({error:'Link expired or unavailable'},404);
 const p=data.parsed as Record<string,unknown>;
 // Possession of the short-lived random lead token grants only the supplied
 // caller form fields, never a member identity or existing reservation token.
 return json({first:p.caller??'',email:p.email??'',phone:p.phone??'',street:p.address??'',zip:p.zip??'',service:p.service??''});
});