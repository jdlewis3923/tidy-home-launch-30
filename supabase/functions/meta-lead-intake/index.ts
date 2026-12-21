import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { handleMetaLead } from './handler.ts';
Deno.serve(req=>handleMetaLead(req,Deno.env.get('META_LEAD_SECRET'),async args=>{
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 return await db.rpc('meta_lead_save',args);
}));
