import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Leaf, Home, Car, CreditCard, Gift, ChevronRight, ShieldCheck, Clock3, Sparkles, Check, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { type DashboardData, formatMoney } from '@/lib/dashboard-data';
import { billingChargeCents } from '@/lib/billing-summary';
import { arrivalWindowLabel } from '@/lib/arrival-windows';
import { supabase } from '@/integrations/supabase/client';
import ScheduleCalendar from './ScheduleCalendar';
import MemberPhoto from './MemberPhoto';
import { resultPhoto, upcomingPhoto, memberPhotoAlt } from '@/lib/member-photo-selection';
import AnimatedNumber from '@/components/motion/AnimatedNumber';
import { serviceSubtitle } from '@/lib/service-subtitle';
import '@/styles/member-mockups.css';
import { useAfterPaint } from '@/hooks/use-after-paint';
import PhotoSharingPreference from './PhotoSharingPreference';
const icons={lawn:Leaf,cleaning:Home,detailing:Car};
export default function MemberOverview({data,children,onVisit,onSkip}:{data:DashboardData;children?:ReactNode;onVisit:()=>void;onSkip:(visit:DashboardData['visits'][number])=>void}) {
 const {language}=useLanguage();const es=language==='es';const [view,setView]=useState<'calendar'|'list'>('calendar');
 const [selected,setSelected]=useState(()=>new Date().toISOString().slice(0,10));
 const completed=[...data.visits].reverse().find(v=>v.status==='complete')??null;
 const [photo,setPhoto]=useState<string|null>(null);const [photoError,setPhotoError]=useState(false);
 const hero=useRef<HTMLElement>(null);
 // Below-the-fold panels render one frame later so the greeting paints in a shorter first task.
 const later=useAfterPaint();
 useEffect(()=>{
  setPhoto(null);setPhotoError(false);
  if(!completed)return;let cancelled=false;
  void supabase.functions.invoke('customer-visit-photos',{body:{visit_id:completed.id}}).then(({data:result,error})=>{
   if(cancelled)return;setPhotoError(!!error||result?.ok===false);
   const photos=(result?.photos??[]) as {url:string;kind:string}[];setPhoto((photos.find(p=>p.kind==='after')??photos[0])?.url??null);
  });return()=>{cancelled=true;};
 },[completed?.id]);
 useEffect(()=>{
  const el=hero.current;if(!el||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const image=el.querySelector('img');if(!image)return;
  let visible=true;let frame=0;const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;});io.observe(el);
  const update=()=>{if(!visible||frame)return;frame=requestAnimationFrame(()=>{image.style.transform=`translateY(${Math.min(26,window.scrollY*.08)}px) scale(1.08)`;frame=0;});};
  window.addEventListener('scroll',update,{passive:true});return()=>{window.removeEventListener('scroll',update);io.disconnect();cancelAnimationFrame(frame);};
 },[]);
 const svcLabel=(s:string)=>es?({lawn:'Cuidado de la Grama',cleaning:'Limpieza del Hogar',detailing:'Cuidado del carro'} as Record<string,string>)[s]??s:({lawn:'Lawn Care',cleaning:'House Cleaning',detailing:'Car Care'} as Record<string,string>)[s]??s;
 const vLabel=(v:{service:string;visit_kind?:string|null})=>v.visit_kind==='quarterly_deep_clean'?(es?'Limpieza profunda de cortesía':'Complimentary deep clean'):svcLabel(v.service);
 const date=(iso?:string|null)=>iso?new Date(iso.slice(0,10)+'T12:00:00').toLocaleDateString(es?'es-US':'en-US',{month:'short',day:'numeric',weekday:'short'}):es?'Por confirmar':'To be confirmed';
 const active=data.subscription?.status==='active';const services=data.subscription?.services??[];
 const heroTopic=resultPhoto(services,'hero');
 const arrivalTopic=upcomingPhoto(data.nextVisit);
 const recentTopic=resultPhoto(completed?[completed.visit_kind==='car_wash'?'car_wash':completed.service]:services,'complete');
 const selectedVisits=data.visits.filter(v=>v.visit_date===selected);
 return <>
 <section ref={hero} className="mockup-hero"><MemberPhoto topic={heroTopic} hero alt={memberPhotoAlt(heroTopic,es)}/><div className="mockup-hero-copy mockup-enter"><span className="mockup-active"><Check size={14}/>{active?(es?'Tu plan está activo':'Your plan is active'):(es?'Tu hogar, atendido':'Your home, handled')}</span><h1>{es?'Bienvenido de nuevo,':'Welcome back,'}<em>{data.firstName}! <span className="mockup-sparkle">✦</span></em></h1><p>{serviceSubtitle(services,es)}</p></div></section>
 <main className="mockup-body"><div className="mockup-stats">
 <Button variant="ghost" className="mockup-stat mockup-enter" onClick={onVisit} disabled={!data.nextVisit}><span className="mockup-icon"><CalendarDays/></span><span><small>{es?'Próxima visita':'Next Visit'}</small><strong>{data.nextVisit?date(data.nextVisit.visit_date):es?'Aún no programada':'Not scheduled yet'}</strong><small>{data.nextVisit?arrivalWindowLabel(data.nextVisit.time_window):es?'Te avisaremos al confirmar.':'We’ll let you know when confirmed.'}</small></span><ChevronRight size={17}/></Button>
 <Button asChild variant="ghost" className="mockup-stat mockup-enter"><Link to="/dashboard/services"><span className="mockup-icon"><Leaf/></span><span><small>{es?'Tu plan':'Your Plan'}</small><strong>{services.length?services.map(svcLabel).join(' + '):es?'Elige tu plan':'Choose your plan'}</strong><small>{data.subscription?formatMoney(data.subscription.monthly_total_cents)+(es?'/mes':'/mo'):es?'Tu hogar, atendido.':'Your home, handled.'}</small></span><ChevronRight size={17}/></Link></Button>
 <Button asChild variant="ghost" className="mockup-stat mockup-enter"><Link to="/billing"><span className="mockup-icon"><CreditCard/></span><span><small>{es?'Próximo cobro':'Next Billing'}</small><strong>{data.subscription?.next_billing_date?date(data.subscription.next_billing_date):es?'Sin fecha todavía':'No date yet'}</strong>{data.subscription&&<small>$<AnimatedNumber value={billingChargeCents(data.subscription)/100} format={n=>n.toFixed(2)}/></small>}</span><ChevronRight size={17}/></Link></Button>
 <Button asChild variant="ghost" className="mockup-stat mockup-gift mockup-enter"><Link to="/dashboard/referrals"><span className="mockup-icon"><Gift/></span><span><small>{es?'Comparte y ahorra':'Share & Save'}</small><strong>{es?'Dale $50 de descuento a un amigo':'Give a friend $50 off'}</strong><small>{es?'Tú recibes $50 cuando se una.':'Get $50 when they join.'}</small></span><ChevronRight size={17}/></Link></Button>
 </div>
 <div className="mockup-grid"><section className="mockup-panel" id="schedule"><div className="mockup-panel-head"><h2><CalendarDays/>{es?'Tu horario':'Your Schedule'}</h2><div className="mockup-segment"><Button variant="ghost" className={view==='calendar'?'active':''} onClick={()=>setView('calendar')} aria-pressed={view==='calendar'}>{es?'Calendario':'Calendar'}</Button><Button variant="ghost" className={view==='list'?'active':''} onClick={()=>setView('list')} aria-pressed={view==='list'}>{es?'Lista':'List'}</Button></div></div>
 {view==='calendar'?<><ScheduleCalendar visits={data.visits} selectedDate={selected} onSelect={setSelected} nextDate={data.nextVisit?.visit_date}/>{selectedVisits.map(v=><Button asChild variant="ghost" key={v.id} className="mockup-calendar-visit"><Link to={`/dashboard/visit/${v.id}`}>{vLabel(v)} · {arrivalWindowLabel(v.time_window)}<ChevronRight size={15}/></Link></Button>)}</>:<div className="mockup-visit-list">{data.upcoming.length?data.upcoming.map(v=>{const Icon=icons[v.service as keyof typeof icons]??CalendarDays;return <div key={v.id}><Button asChild variant="ghost"><Link to={`/dashboard/visit/${v.id}`}><Icon/>{date(v.visit_date)} · {vLabel(v)}<ChevronRight/></Link></Button>{v.status==='scheduled'&&<Button variant="link" onClick={()=>onSkip(v)}>{es?'Omitir':'Skip'}</Button>}</div>}):<p className="py-8 text-sm">{es?'Tus próximas visitas aparecerán aquí.':'Your upcoming visits will appear here.'}</p>}</div>}
 </section>
 {!later?<div className="mockup-side"/>:<div className="mockup-side"><section className="mockup-panel"><h2><ShieldCheck/>{es?'Servicio reciente':'Recent Service'}</h2><div className="mockup-recent">{photo?<img src={photo} alt={es?'Foto de tu servicio completado':'Photo from your completed service'} width={180} height={136} loading="lazy" decoding="async" onError={()=>{setPhoto(null);setPhotoError(true);}}/>:<MemberPhoto topic={recentTopic} className="mockup-recent-photo" alt={memberPhotoAlt(recentTopic,es)}/>}<div>{completed?<><p>{date(completed.visit_date)}</p><strong>{svcLabel(completed.service)}</strong><p>{arrivalWindowLabel(completed.time_window)}</p><span className="mockup-active"><Check size={13}/>{es?'Completado':'Completed'}</span><br/><Link className="mockup-text-link mt-2" to={`/dashboard/visit/${completed.id}`}>{es?'Ver detalles y fotos':'View details & photos'}<ChevronRight size={14}/></Link>{photoError&&<p>{es?'Fotos no disponibles temporalmente.':'Photos temporarily unavailable.'}</p>}</>:<p>{es?'Las fotos de tu primera visita aparecerán aquí.':'Your first visit photos will appear here.'}</p>}</div></div></section>
 <section className="mockup-panel mockup-upcoming"><MemberPhoto topic={arrivalTopic} alt={memberPhotoAlt(arrivalTopic,es)}/><div><h2><CalendarDays/>{es?'Próximas visitas':'Upcoming Visits'}</h2><p>{data.nextVisit?`${date(data.nextVisit.visit_date)} · ${vLabel(data.nextVisit)}`:es?'No tienes más visitas programadas.':'No additional visits scheduled.'}</p><Link to="/dashboard/schedule" className="mockup-text-link">{es?'Ver el horario completo':'View full schedule'}<ArrowRight size={16}/></Link></div></section></div>}</div>
 {later&&<><section className="mockup-skyline"><MemberPhoto topic="leisure" alt={memberPhotoAlt('leisure',es)}/><h2>{es?'Disfruta':'Enjoy'} <span className="mockup-sparkle">✦</span><br/><em>{es?'Más Vida.':'More Life.'}</em></h2><div className="mockup-skyline-points"><span><ShieldCheck/>{es?'Nos encargamos de las tareas':'We Handle the Chores'}</span><span><Clock3/>{es?'Recupera tu tiempo':'Save Time'}</span><span><Home/>{es?'Tu hogar y grama, siempre cuidados':'Your Home & Yard, Always Kept'}</span></div></section>
 <div className="mockup-extra">{children}<PhotoSharingPreference /></div></>}</main></>;
}
