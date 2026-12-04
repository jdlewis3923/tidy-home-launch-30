import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'https://deno.land/x/zod@v3.22.4/mod.ts';
import { admin } from '../_shared/jobber.ts';
const Input = z.object({ visit_id: z.string().uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: z.string().min(3).max(500).optional() });
Deno.serve(async req => {
  const json = (data: unknown, status=200) => new Response(JSON.stringify(data), {status,headers:{...corsHeaders,'Content-Type':'application/json'}});
  if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
  try {
    const b=Input.safeParse(await req.json()); if(!b.success)return json({error:'invalid_body'},400);
    const db=admin(); const token=(req.headers.get('Authorization')??'').replace(/^Bearer\s+/i,'');
    const {data:u}=await db.auth.getUser(token); if(!u.user)return json({error:'unauthorized'},401);
    const {data:roles}=await db.from('user_roles').select('role').eq('user_id',u.user.id).eq('role','admin');
    const isAdmin=Boolean(roles?.length) && Boolean(b.data.reason);
    const {data:m}=await db.from('jobber_visits').select('id,user_id,status,deleted_at').eq('id',b.data.visit_id).maybeSingle();
    if(!m){
      const caller=(await import('https://esm.sh/@supabase/supabase-js@2.45.4')).createClient(Deno.env.get('SUPABASE_URL')??'',Deno.env.get('SUPABASE_ANON_KEY')??'',{global:{headers:{Authorization:`Bearer ${token}`}}});
      const {data,error}=isAdmin ? await caller.rpc('admin_move_visit',{_visit:b.data.visit_id,_date:b.data.date,_window:null,_reason:b.data.reason}) : await caller.rpc('customer_move_visit',{_visit:b.data.visit_id,_date:b.data.date});
      return error ? json({error:error.message},409) : json(data);
    }
    if(m.user_id!==u.user.id && !isAdmin)return json({error:'not_found'},404);
    if(m.status!=='scheduled' || m.deleted_at)return json({error:'visit_not_movable'},409);
    const r=await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/jobber-sync`,{method:'POST',headers:{Authorization:`Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,'Content-Type':'application/json'},body:JSON.stringify({action:'move_visit',mirror_id:m.id,date:b.data.date,admin_override:isAdmin,reason:b.data.reason,actor:u.user.id,skip_connecteam:req.headers.get('x-audit-skip-connecteam')==='true'})});
    const text=await r.text(); return new Response(text,{status:r.status,headers:{...corsHeaders,'Content-Type':'application/json'}});
  } catch(e){return json({error:String(e)},500);}
});