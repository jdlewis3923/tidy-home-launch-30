import "@/styles/area-utilities.css";
import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useHasRoleState } from '@/hooks/useHasRole';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Monitor, Smartphone, RefreshCw, Mail, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
type Template={id:string;name:string;source:string;subject:string;lang:string;status:string;html?:string};
export default function AdminEmailGallery(){
 const {hasRole,isLoading}=useHasRoleState('admin');
 const previewRequest=useRef(0);
 const [templates,setTemplates]=useState<Template[]>([]),[selected,setSelected]=useState<Template|null>(null),[search,setSearch]=useState(''),[group,setGroup]=useState('all'),[mode,setMode]=useState<'desktop'|'mobile'>('desktop'),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const load=async()=>{setLoading(true);setError('');const {data,error}=await supabase.functions.invoke('email-gallery',{method:'GET'});if(error)setError('Email previews could not load. Try again.');else setTemplates(data.templates??[]);setLoading(false);};
 useEffect(()=>{if(hasRole)void load();},[hasRole]);
 const filtered=useMemo(()=>templates.filter(t=>(group==='all'||(group==='excluded'?t.status==='excluded':t.source.startsWith(group)))&&`${t.name} ${t.subject} ${t.source} ${t.lang}`.toLowerCase().includes(search.toLowerCase())),[templates,search,group]);
 const open=async(t:Template)=>{const request=++previewRequest.current;setSelected({...t,html:undefined});setError('');const {data,error}=await supabase.functions.invoke(`email-gallery?id=${encodeURIComponent(t.id)}`,{method:'GET'});if(request!==previewRequest.current)return;if(error)setError('This preview could not load. Try again.');else {setSelected(data.template); if(window.innerWidth<768) document.getElementById('email-preview')?.scrollIntoView({behavior:'smooth'});}};
 if(isLoading)return <div className="p-6 text-muted-foreground">Loading…</div>;
 if(!hasRole)return <Navigate to="/login" replace/>;
 return <main className="mx-auto max-w-[1500px] p-4 md:p-6">
  <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><div><Link to="/admin/email-health" className="mb-2 inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4"/>Email health</Link><h1 className="text-2xl font-semibold text-foreground">Email gallery</h1><p className="mt-1 text-sm text-muted-foreground">{templates.length} previews · English / Español</p></div><Button variant="outline" size="icon" title="Refresh previews" aria-label="Refresh previews" onClick={load}><RefreshCw className="h-4 w-4"/></Button></div>
  <div className="mb-5 flex flex-wrap gap-2"><Input className="max-w-sm" placeholder="Search emails" aria-label="Search emails" value={search} onChange={e=>setSearch(e.target.value)}/>{['all','Brevo','Lifecycle','Pro','Code','excluded'].map(g=><Button key={g} variant={group===g?'default':'outline'} onClick={()=>setGroup(g)}>{g==='all'?'All':g==='excluded'?'Paperwork':g}</Button>)}</div>
  {error&&<div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-destructive p-4 text-destructive">{error}<Button variant="outline" onClick={()=>selected?void open(selected):void load()}>Try again</Button></div>}
  <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]"><aside className="max-h-[65vh] overflow-y-auto border-y border-border lg:max-h-[80vh]">{loading?<p className="p-4 text-muted-foreground">Loading previews…</p>:filtered.length?filtered.map(t=><Button key={t.id} variant="ghost" className={`h-auto w-full justify-start rounded-none border-b border-border px-3 py-4 text-left ${selected?.id===t.id?'bg-accent':''}`} onClick={()=>void open(t)}><span className="min-w-0 whitespace-normal"><span className="block text-sm font-semibold">{t.name}</span><span className="mt-1 block text-xs text-muted-foreground">{t.source} · {t.lang.toUpperCase()}</span><span className="mt-1 block text-xs text-muted-foreground">{t.subject}</span></span></Button>):<p className="p-4 text-muted-foreground">No matching emails.</p>}</aside>
   <section id="email-preview" className="min-w-0 scroll-mt-16">{selected?<><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h2 className="break-words text-lg font-semibold">{selected.subject}</h2><p className="text-sm text-muted-foreground">{selected.source}{selected.status==='excluded'?' · Original paperwork design':selected.status==='provider-blocked'?' · Proposed design; Brevo update blocked':''}</p></div><div className="flex gap-1"><Button variant={mode==='desktop'?'default':'outline'} size="icon" aria-label="Desktop preview" title="Desktop preview" onClick={()=>setMode('desktop')}><Monitor className="h-4 w-4"/></Button><Button variant={mode==='mobile'?'default':'outline'} size="icon" aria-label="390-pixel mobile preview" title="390-pixel mobile preview" onClick={()=>setMode('mobile')}><Smartphone className="h-4 w-4"/></Button></div></div><div className="overflow-x-auto border border-border bg-muted">{selected.html?<iframe key={`${selected.id}-${mode}`} title={`${selected.name} ${mode} preview`} sandbox="allow-same-origin" srcDoc={selected.html} className={`${mode==='mobile'?'w-[390px]':'w-[800px]'} mx-auto block h-[1100px] border-0`} />:<p className="p-8 text-muted-foreground">Loading email…</p>}</div></>:<div className="flex min-h-72 flex-col items-center justify-center gap-3 border-y border-border text-muted-foreground"><Mail className="h-8 w-8"/><p>Select an email</p></div>}</section>
  </div>
 </main>;
}
