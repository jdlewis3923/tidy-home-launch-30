import { CalendarDays, MapPin, Leaf, Home, Car, Star, ShieldCheck, CalendarCheck, BadgeCheck, Info } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { calculatePricing, serviceLabels, frequencyLabels, type ConfigState } from '@/lib/dashboard-pricing';

import AnimatedNumber from '@/components/motion/AnimatedNumber';

import StepServices from './steps/StepServices';
import StepFrequency from './steps/StepFrequency';
import StepProperty from './steps/StepProperty';
import '@/styles/member-mockups.css';
const icons={lawn:Leaf,cleaning:Home,detailing:Car};
export default function CheckoutPlanOverview({state,onChange,allowAll=false}:{state:ConfigState;onChange:(s:ConfigState)=>void;allowAll?:boolean}) {
 const {language}=useLanguage();const es=language==='es';const pricing=calculatePricing(state);
 const founding=state.foundingMember===true;
 return <div className="mockup-plan-grid">
  <div className="mockup-plan-controls mockup-enter">
   <section><h2><span className="mockup-plan-number">1</span>{es?'Elige un servicio':'Choose a Service'}</h2><StepServices state={state} onChange={onChange} allowAll={allowAll} /></section>
   {state.services.length>0&&<><section><h2><span className="mockup-plan-number">2</span>{es?'Elige la frecuencia':'Pick a Visit Frequency'}</h2><StepFrequency state={state} onChange={onChange} /></section>
   <section><h2><span className="mockup-plan-number">3</span>{es?(state.services.length===1&&state.services[0]==='lawn'?'Selecciona el tamaño de la grama':'Selecciona el tamaño'):(state.services.length===1&&state.services[0]==='lawn'?'Select Your Lawn Size':'Select Your Service Size')}</h2><StepProperty state={state} onChange={onChange} /></section></>}
   {state.services.includes('lawn')&&<p className="mockup-info mt-4"><Info size={20} className="shrink-0" />{es?'Medimos solo la grama y confirmamos el tamaño y el precio antes de tu primera visita.':'We measure grass only and confirm your lawn size and price before your first visit.'}</p>}
  </div>
  <aside className="mockup-summary mockup-enter" aria-label={es?'Tu plan':'Your Plan'}><h2 className="mockup-summary-head"><span className="mockup-summary-stripe" aria-hidden="true"/>{es?'Tu Plan':'Your Plan'}</h2><div className="mockup-summary-body">
   {state.services.length===0&&<p className="text-sm">{es?'Elige un servicio para ver tu plan.':'Choose a service to see your plan.'}</p>}
   {state.services.map(svc=>{const Icon=icons[svc];return <div className="mockup-summary-row" key={svc}><span className="mockup-icon"><Icon /></span><span><strong>{es?({lawn:'Cuidado de la Grama',cleaning:'Limpieza del Hogar',detailing:'Cuidado del carro'})[svc]:serviceLabels[svc]}</strong><small>{svc==='detailing'?(es?'2 lavados al mes':'2 washes a month'):es?({monthly:'Una vez al mes',biweekly:'Cada 2 semanas',weekly:'Semanal'})[state.frequencies[svc]??'monthly']:frequencyLabels[state.frequencies[svc]??'monthly']}</small></span></div>})}
   <div className="mockup-summary-row"><CalendarDays /><span><strong>{es?'Día preferido':'Preferred Day'}</strong><small>{state.preferredDay?(es?({Monday:'Lunes',Tuesday:'Martes',Wednesday:'Miércoles',Thursday:'Jueves',Friday:'Viernes',Saturday:'Sábado'} as Record<string,string>)[state.preferredDay]??state.preferredDay:state.preferredDay):es?'Por confirmar':'To be confirmed'} {state.preferredTime?(es?(state.preferredTime.toLowerCase().includes('morning')?'por la mañana':'por la tarde'):state.preferredTime):''}</small></span></div>
   <div className="mockup-summary-row"><MapPin /><span><strong>{es?'Zona de servicio':'Service Area'}</strong><small>ZIP {state.zip||'—'}</small></span></div>
   <div className="mockup-summary-total"><span>{es?'Total mensual':'Monthly Total'}</span><strong>$<AnimatedNumber value={pricing.ongoing} format={n=>n.toFixed(2)} /><small>/{es?'mes':'mo'}</small></strong></div>
   {founding&&<div className="mockup-benefits"><Star fill="currentColor" /><div><b>{es?'Beneficios de miembro fundador':'Founding Member Benefits'}</b>{es?'Precio protegido · Adicional gratis en la primera visita':'Locked pricing · Free add-on on your first visit'}</div></div>}
   {!founding&&<div className="mockup-benefits"><ShieldCheck /><div><b>{es?'Tu hogar, atendido':'Your home, handled'}</b>{es?'Cancela cuando quieras · Garantía de 48 horas':'Cancel anytime · 48-hour guarantee'}</div></div>}
  </div></aside>
 </div>;
}
