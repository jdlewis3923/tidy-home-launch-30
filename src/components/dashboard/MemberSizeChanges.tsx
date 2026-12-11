import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
type Proposal = { id: string; service: string; monthly_cents: number; status: string };
export default function MemberSizeChanges() {
  const { language } = useLanguage(); const es=language==='es';
  const [rows,setRows]=useState<Proposal[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function load(){const {data,error}=await supabase.from('member_size_changes').select('id,service,monthly_cents,status').in('status',['pending','confirmed']);if(error)setError(error.message);else setRows(data??[]);}
  useEffect(()=>{void load();},[]);
  async function respond(id:string,accept:boolean){setBusy(true);setError('');const {data,error}=await supabase.functions.invoke('member-size-change',{body:{action:'respond',change_id:id,accept}});if(error||!data?.ok)setError(es?'No se completó el cambio. Tu aprobación se conserva; vuelve a intentar.':'The change did not finish. Your approval is retained; please retry.');else await load();setBusy(false);}
  return <>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}{rows.map(r=><section key={r.id} className="my-4 border-y border-border py-5"><h2 className="text-lg font-semibold">{es?'Revisa el tamaño de tu plan':'Review your plan size'}</h2><p className="my-3 text-sm">{es?'El precio verificado será':'Your verified price will be'} ${(r.monthly_cents/100).toFixed(2)}{es?' al mes, desde tu próxima factura.':' a month, starting with your next bill.'}</p><div className="flex flex-wrap gap-3"><Button disabled={busy} onClick={()=>void respond(r.id,true)}>{es?'Confirmar tamaño':'Confirm size'}</Button><Button variant="outline" disabled={busy||r.status==='confirmed'} onClick={()=>void respond(r.id,false)}>{es?'Rechazar':'Decline'}</Button></div></section>)}</>;
}