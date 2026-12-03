import { useEffect, useState } from 'react';
import { openTidyChat } from '@/lib/chatLauncher';
import { Link } from 'react-router-dom';
import { Check, CalendarDays, UserRoundCheck, ArrowRight, Loader2, ClipboardCheck, ChevronRight, ShieldCheck } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useDashboardData } from '@/lib/dashboard-data';
import { Button } from '@/components/ui/button';
import CheckoutShell, { CheckoutStepper } from './CheckoutShell';
import MemberPhoto from './MemberPhoto';
import { resultPhoto, memberPhotoAlt } from '@/lib/member-photo-selection';
import logo from '@/assets/tidy-official-logo.webp';
import '@/styles/member-mockups.css';
export type ReservationCompleteData = { first?: string; services?: string[]; firstVisit?: string; preferred?: string; founding?: boolean; updated?: boolean; waitlist?: string[]; identity?: string; nextSteps?: string };
export function serviceSubtitle(services: string[], es: boolean, future = false) {
 if(services.length>1) return es?'Tu hogar y sus servicios, atendidos.':'Your home and its services are handled.';
 if(services.includes('lawn')) return es?(future?'Tu jardín está en camino a lucir mejor.':'Tu jardín, cuidado como merece.'):(future?'Your yard is on the way to looking its best.':'Your yard is handled. Enjoy more life.');
 if(services.includes('cleaning')) return es?(future?'Tu hogar está en camino a sentirse más limpio.':'Tu hogar, limpio y cuidado.'):(future?'Your home is on the way to feeling cleaner.':'Your home is handled. Enjoy more life.');
 if(services.includes('detailing')) return es?'Tu auto, cuidado como merece.':'Your car is handled. Enjoy more life.';
 return es?'Tu hogar, atendido.':'Your home, handled.';
}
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
 if(!ready)return <CheckoutShell current={4} title={failed?(es?'Revisa tu pago':'Check Your Payment'):(es?'Confirmando tu pago':'Confirming Your Payment')} subtitle={failed?(es?'No se pudo confirmar el pago. Inténtalo de nuevo.':'Payment could not be confirmed. Please try again.'):(es?'Esperando la confirmación de pago.':'Waiting for payment confirmation.')}><div className="text-center"><div className="checkout-complete-check">{failed?<ShieldCheck />:<Loader2 className="animate-spin" />}</div><Button asChild className="checkout-primary mt-6"><Link to={failed?'/dashboard/plan':'/dashboard'}>{failed?(es?'Intentar de nuevo':'Try again'):(es?'Ir a mi cuenta':'Go to my dashboard')}<ArrowRight /></Link></Button><Button variant="link" className="mt-4" onClick={()=>openTidyChat({kind:failed?'payment_error':'checkout_complete',step:'complete'})}>{es?'Chatea con nosotros':'Chat with us'}</Button></div></CheckoutShell>;
 const waitlistOnly=!!reservation?.waitlist?.length&&!services.length;
 const visit=reservation?.firstVisit||(data.nextVisit?new Date(`${data.nextVisit.visit_date}T12:00:00`).toLocaleDateString(es?'es-US':'en-US',{weekday:'long',month:'long',day:'numeric'}):es?'Estamos confirmando tu día y horario.':'We’re confirming your day and window.');
 const nextSteps=reservation?.nextSteps||(reservation?(es?'Confirma y agrega tu tarjeta. Tu primer mes se cobra al confirmar, y luego en la misma fecha cada mes.':'Confirm and add your card. Your first month is charged when you confirm, then on the same date each month.'):(es?'Revisa tu horario, guarda los datos de acceso y administra tu plan desde tu cuenta.':'Review your schedule, save access details, and manage your plan from your dashboard.'));
 return <div className="checkout-premium mockup-page mockup-complete">
  {celebrate&&<div className="mockup-confetti" aria-hidden="true">{Array.from({length:24},(_,i)=><span key={i}/>)}</div>}
  <header className="checkout-topbar"><div className="checkout-topbar-inner"><Link to="/founding" className="checkout-logo"><img src={logo} alt="TIDY®" width={58} height={58}/></Link><span className="checkout-brand"><sup>®</sup> Home Concierge</span><span className="checkout-secure"><ShieldCheck size={14}/>{es?'Pago seguro':'Secure Checkout'}</span><Button variant="ghost" className="checkout-language" onClick={()=>setLanguage(es?'en':'es')}>{es?'EN':'ES'}</Button></div></header>
  <CheckoutStepper labels={es?['Plan','Extras','Datos','Revisión','Pago','Listo']:['Plan','Add-ons','Details','Review','Payment','Complete']} current={5}/>
  <div className="mockup-complete-inner"><section className="mockup-complete-hero">
   <div className="mockup-complete-copy mockup-enter"><span className="mockup-confirmed-pill"><Check size={19}/>{waitlistOnly?(es?'En la lista de espera':'You’re on the waitlist'):reservation?(es?'Reserva confirmada':'Reservation Confirmed'):(es?'Membresía confirmada':'Membership Confirmed')}</span><h1>{es?'¡Todo listo':'You’re all set'}{first&&<>, <em>{first}</em></>}! <span className="mockup-sparkle">✦</span></h1><p>{serviceSubtitle(services,es,true)}</p>{reservation?.updated&&<p className="text-sm">{es?'Actualizamos tu reserva anterior.':'We updated your earlier reservation.'}</p>}</div>
   <MemberPhoto topic={photoTopic} hero className="mockup-complete-photo" alt={memberPhotoAlt(photoTopic,es)}/>
  </section>
  <div className="mockup-complete-cards">
   <Button asChild variant="ghost" className="mockup-glass mockup-enter"><Link to="/dashboard/schedule"><CalendarDays size={34}/><span><strong>{es?'Tu primera visita':'Your first visit'}</strong><small>{visit}{reservation?.preferred&&<><br/>{reservation.preferred}</>}{data.nextVisit?.time_window&&<><br/>{data.nextVisit.time_window}</>}</small></span><ChevronRight size={22}/></Link></Button>
   <Button asChild variant="ghost" className="mockup-glass mockup-enter"><Link to="/dashboard/schedule"><UserRoundCheck size={34}/><span><strong>{es?'Tu Pro':'Your Pro'}</strong><small>{data.nextVisit?.crew_name||(es?'Los datos de tu Pro aparecerán al confirmar la asignación.':'Your Pro’s details will appear when the assignment is confirmed.')}</small></span><ChevronRight size={22}/></Link></Button>
   <Button asChild variant="ghost" className="mockup-glass mockup-enter"><Link to="/account"><ClipboardCheck size={34}/><span><strong>{es?'Próximos pasos':'Next steps'}</strong><small>{nextSteps}</small></span><ChevronRight size={22}/></Link></Button>
  </div>
  {!!reservation?.waitlist?.length&&<p className="mt-5 text-sm">{es?'En lista de espera':'On the waitlist'}: {reservation.waitlist.map(s=>({lawn:es?'Césped':'Lawn Care',cleaning:es?'Limpieza':'House Cleaning',detailing:es?'Auto':'Car Care'}[s]??s)).join(', ')}</p>}
  <div className="mockup-complete-actions"><Button asChild className="checkout-primary"><Link to="/dashboard">{es?'Ir a mi cuenta':'Go to my dashboard'}<ArrowRight size={26}/></Link></Button><Button variant="link" className="mockup-chat" onClick={()=>openTidyChat({kind:'checkout_complete',step:'complete',reservationId:reservation?.identity})}>{es?'Chatea con nosotros':'Chat with us'}<ChevronRight size={15}/></Button></div>
 </div></div>;
}
