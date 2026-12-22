import "@/styles/brand-system.css";
import "@/styles/route-surfaces.css";
import { useEffect, useState } from 'react';
import { openTidyChat } from '@/lib/chatLauncher';
import { Link } from 'react-router-dom';
import { Check, CalendarDays, UserRoundCheck, ArrowRight, Loader2, ClipboardCheck, ChevronRight, ShieldCheck, Share2 } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useDashboardData } from '@/lib/dashboard-data';
import { Button } from '@/components/ui/button';
import CheckoutShell, { CheckoutStepper } from './CheckoutShell';
import MemberPhoto from './MemberPhoto';
import { resultPhoto, memberPhotoAlt } from '@/lib/member-photo-selection';
import logo from '@/assets/tidy-official-logo.webp';
import '@/styles/member-mockups.css';
import { serviceSubtitle } from '@/lib/service-subtitle';
import ReferralShareCard from '@/components/founding/ReferralShareCard';
import { NextdoorShareWhenOn } from '@/components/founding/NextdoorShareBlock';
export { serviceSubtitle } from '@/lib/service-subtitle';
export type ReservationCompleteData = { first?: string; services?: string[]; firstVisit?: string; preferred?: string; founding?: boolean; updated?: boolean; waitlist?: string[]; identity?: string; nextSteps?: string; welcome?: string; note?: string; /** Finished membership card shown above the confirmation (reservations). */ card?: import('react').ReactNode; referralCode?: string | null };
export default function CheckoutComplete({ status, reservation }: { status?: 'verifying' | 'succeeded' | 'processing' | 'failed'; reservation?: ReservationCompleteData }) {
 const {language,setLanguage}=useLanguage();const es=language==='es';const data=useDashboardData();
 const confirmed=status==='succeeded'||(!status&&data.subscription?.status==='active'&&!!data.subscription.stripe_subscription_id);
 const failed=status==='failed';const ready=confirmed||!!reservation;
 const first=reservation?.first||data.firstName;const services=reservation?.services??data.subscription?.services??[];
 const photoTopic=resultPhoto(services,'complete');
 const [celebrate,setCelebrate]=useState(false);
 useEffect(()=>{
  if(!ready || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const key=`tidy_completion_celebrated:${reservation?.identity||data.subscription?.id||first||'complete'}`;
  try{if(sessionStorage.getItem(key))return;sessionStorage.setItem(key,'1');setCelebrate(true);}catch{ /* no storage: do not repeat on refresh */ }
  const timer=setTimeout(()=>setCelebrate(false),2700);return()=>clearTimeout(timer);
 },[ready,reservation?.identity,data.subscription?.id,first]);
 if(!ready)return <CheckoutShell current={4} title={failed?(es?'Revisa tu tarjeta':'Check Your Card'):(es?'Confirmando tu tarjeta':'Confirming Your Card')} subtitle={failed?(es?'No se pudo confirmar tu tarjeta. Inténtalo de nuevo.':'Your card could not be confirmed. Please try again.'):(es?'Esperando la confirmación de tu tarjeta.':'Waiting for your card confirmation.')}><div className="text-center"><div className="checkout-complete-check">{failed?<ShieldCheck />:<Loader2 className="animate-spin" />}</div><Button asChild className="checkout-primary mt-6"><Link to={failed?'/dashboard/plan':'/dashboard'}>{failed?(es?'Intentar de nuevo':'Try again'):(es?'Ir a mi cuenta':'Go to my dashboard')}<ArrowRight /></Link></Button><Button variant="link" className="mt-4" onClick={()=>openTidyChat({kind:failed?'payment_error':'checkout_complete',step:'complete'})}>{es?'Chatea con nosotros':'Chat with us'}</Button></div></CheckoutShell>;
 const waitlistOnly=!!reservation?.waitlist?.length&&!services.length;
 const carList=!!reservation?.waitlist?.length&&reservation.waitlist.every(s=>s==='detailing');
 const visit=reservation?.firstVisit||(data.nextVisit?new Date(`${data.nextVisit.visit_date}T12:00:00`).toLocaleDateString(es?'es-US':'en-US',{weekday:'long',month:'long',day:'numeric'}):es?'Estamos confirmando tu día y horario.':'We’re confirming your day and window.');
 const nextSteps=reservation?.nextSteps||(reservation?(es?'Confirma y añade tu tarjeta. No se cobra nada hasta después de tu primera visita. Después, tu plan se cobra en la misma fecha cada mes.':'Confirm and add your card. Nothing is charged until after your first visit. After that, your plan is charged on the same date each month.'):(es?'Revisa tu horario, guarda los datos de acceso y administra tu plan desde tu cuenta.':'Review your schedule, save access details, and manage your plan from your dashboard.'));
 const cards=[
  {key:'visit',to:'/dashboard/schedule',icon:<CalendarDays size={34}/>,title:es?'Tu primera visita':'Your first visit',body:<>{visit}{reservation?.preferred&&<><br/>{reservation.preferred}</>}{!reservation&&data.nextVisit?.time_window&&<><br/>{data.nextVisit.time_window}</>}</>},
  {key:'pro',to:'/dashboard/schedule',icon:<UserRoundCheck size={34}/>,title:es?'Tu Pro':'Your Pro',body:(!reservation&&data.nextVisit?.crew_name)||(es?'Los datos de tu Pro aparecerán al confirmar la asignación.':'Your Pro’s details will appear when the assignment is confirmed.')},
  {key:'next',to:'/account',icon:<ClipboardCheck size={34}/>,title:es?'Próximos pasos':'Next steps',body:nextSteps},
 ];
 const share=async()=>{const url=`${window.location.origin}/refer`;const text=es?'Reservé mi Hogar Fundador con Tidy. Mira tu precio:':'I booked my Tidy Founding Home. See your price:';try{if(navigator.share){await navigator.share({title:'Tidy',text,url});return;}await navigator.clipboard?.writeText(`${text} ${url}`);}catch{/* dismissed */}};
 return <div className="checkout-premium mockup-page mockup-complete brand">
  {celebrate&&<div className="mockup-confetti" aria-hidden="true">{Array.from({length:24},(_,i)=><span key={i}/>)}</div>}
  <header className="checkout-topbar"><div className="checkout-topbar-inner"><Link to="/founding" className="checkout-logo"><img src={logo} alt="TIDY®" width={58} height={58}/></Link><span className="checkout-brand tidy-tagline"><sup>®</sup> Home Concierge</span>{reservation?<span className="checkout-secure">{es?'Reserva':'Booking'}</span>:<span className="checkout-secure"><ShieldCheck size={14}/>{es?'Pago seguro':'Secure Checkout'}</span>}<Button variant="ghost" className="checkout-language" onClick={()=>setLanguage(es?'en':'es')}>{es?'EN':'ES'}</Button></div></header>
  {!reservation&&<CheckoutStepper labels={es?['Plan','Extras','Datos','Revisión','Pago','Listo']:['Plan','Add-ons','Details','Review','Payment','Complete']} current={5}/>}
  <div className="mockup-complete-inner">{reservation?.referralCode&&<NextdoorShareWhenOn code={reservation.referralCode} lang={es?'es':'en'}/>}{reservation?.referralCode&&<ReferralShareCard code={reservation.referralCode} lang={es?'es':'en'}/>}{reservation?.card&&<div className="mockup-complete-card" data-testid="complete-member-card">{reservation.card}</div>}<section className="mockup-complete-hero">
   <div className="mockup-complete-copy mockup-enter"><span className="mockup-confirmed-pill"><Check size={19}/>{waitlistOnly?(carList?(es?'Estás en la lista prioritaria':'You’re on the priority list'):(es?'En la lista de espera':'You’re on the waitlist')):reservation?(es?'Ya estás reservado':'You’re booked'):(es?'Membresía confirmada':'Membership Confirmed')}</span><h1>{reservation?.welcome?<>{reservation.welcome} <span className="mockup-sparkle">✦</span></>:<>{es?'¡Todo listo':'You’re all set'}{first&&<>, <em>{first}</em></>}! <span className="mockup-sparkle">✦</span></>}</h1><p>{serviceSubtitle(services,es,true)}</p>{reservation?.note&&<p className="text-sm font-semibold">{reservation.note}</p>}{reservation?.updated&&<p className="text-sm">{es?'Actualizamos tu reserva anterior.':'We updated your earlier booking.'}</p>}</div>
   <MemberPhoto topic={photoTopic} hero className="mockup-complete-photo" alt={memberPhotoAlt(photoTopic,es)}/>
  </section>
  <div className="mockup-complete-cards">{cards.map(c=>reservation?<div key={c.key} className="mockup-glass mockup-enter inline-flex items-center gap-2 rounded-md px-4 py-2">{c.icon}<span><strong>{c.title}</strong><small>{c.body}</small></span></div>:<Button key={c.key} asChild variant="ghost" className="mockup-glass mockup-enter"><Link to={c.to}>{c.icon}<span><strong>{c.title}</strong><small>{c.body}</small></span><ChevronRight size={22}/></Link></Button>)}</div>
  {!!reservation?.waitlist?.length&&<p className="mt-5 text-sm">{carList?(es?'Cuidado del carro completo por ahora. En la lista prioritaria':'Car care is full right now. On the priority list'):(es?'En lista de espera':'On the waitlist')}: {reservation.waitlist.map(s=>({lawn:es?'Grama':'Lawn Care',cleaning:es?'Limpieza':'House Cleaning',detailing:es?'Auto':'Car Care'}[s]??s)).join(', ')}</p>}
  <div className="mockup-complete-actions">{reservation?<><Button asChild className="checkout-primary"><a href="sms:+17868291141">{es?'Escríbenos (786) 829-1141':'Text us (786) 829-1141'}<ArrowRight size={26}/></a></Button>{!reservation.referralCode&&<Button variant="outline" className="mt-3" onClick={share}><Share2 size={18}/>{es?'Comparte con un vecino':'Share with a neighbor'}</Button>}</>:<Button asChild className="checkout-primary"><Link to="/dashboard">{es?'Ir a mi cuenta':'Go to my dashboard'}<ArrowRight size={26}/></Link></Button>}<Button variant="link" className="mockup-chat" onClick={()=>openTidyChat({kind:'checkout_complete',step:'complete',reservationId:reservation?.identity})}>{es?'Chatea con nosotros':'Chat with us'}<ChevronRight size={15}/></Button></div>
 </div></div>;
}
