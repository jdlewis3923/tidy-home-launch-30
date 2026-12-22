import "@/styles/route-surfaces.css";
import { Leaf, Home, Car, ChevronRight, CalendarDays, MapPin, Star } from 'lucide-react';
import { ConfigState, calculatePricing, hasCustomQuote } from '@/lib/dashboard-pricing';
import { checkoutDueToday } from '@/lib/checkout-stages';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import AnimatedNumber from '@/components/motion/AnimatedNumber';
import { useAddonCatalog } from '@/hooks/useAddonCatalog';
import { useLaunchConfig } from '@/hooks/useLaunchConfig';
import { carVisitsLine } from '@/lib/launch';

interface Props { state: ConfigState; onEdit: () => void; onEditDetails?: () => void; }
const ICONS = { cleaning: Home, lawn: Leaf, detailing: Car };
export default function StepReview({ state, onEdit, onEditDetails }: Props) {
  const { language } = useLanguage(); const es = language === 'es';
  const pricing = calculatePricing(state); const custom = hasCustomQuote(state);
  const catalog = useAddonCatalog();
  const launchCfg = useLaunchConfig();
  const founding = state.foundingMember === true;
  const names = es ? { cleaning: 'Limpieza del Hogar', lawn: 'Cuidado de la Grama', detailing: 'Cuidado del carro' } : { cleaning: 'House Cleaning', lawn: 'Lawn Care', detailing: 'Car Care' };
  const cadences = es ? { monthly: 'Una vez al mes', biweekly: 'Cada 2 semanas', weekly: 'Cada semana' } : { monthly: 'Once a month', biweekly: 'Every 2 weeks', weekly: 'Every week' };
  const day = es ? ({Monday:'Lunes',Tuesday:'Martes',Wednesday:'Miércoles',Thursday:'Jueves',Friday:'Viernes',Saturday:'Sábado'} as Record<string,string>)[state.preferredDay] ?? state.preferredDay : state.preferredDay;
  return <div className="space-y-4">
    {pricing.servicePrices.map(sp => { const Icon = ICONS[sp.service]; return <div className="checkout-card checkout-service-row" key={sp.service}>
      <span className={`checkout-icon checkout-icon-${sp.service}`}><Icon aria-hidden size={25} /></span>
      <div className="min-w-0 flex-1"><h2>{names[sp.service]}</h2><p>{sp.service === 'detailing' ? es ? 'Lavado Shine · mensual' : 'Shine Wash · monthly' : cadences[state.frequencies[sp.service] ?? 'monthly']}</p>{sp.service === 'detailing' && <p>{carVisitsLine(launchCfg, es ? 'es' : 'en')}</p>}</div>
      <Button variant="ghost" className="checkout-edit h-auto px-0 hover:bg-transparent" onClick={onEdit} aria-label={es ? `Editar ${names[sp.service]}` : `Edit ${names[sp.service]}`}>
        <span className="checkout-price-pill">{custom ? es ? 'Cotización' : 'Quote' : `$${sp.price.toFixed(2)}/${es ? 'mes' : 'mo'}`}</span><ChevronRight size={17} />
      </Button>
    </div>; })}
    <section className="checkout-card">
      <div className="flex items-center justify-between"><h2 className="text-base font-bold">{es ? 'Detalles del servicio' : 'Service Details'}</h2><Button variant="ghost" size="icon" onClick={onEditDetails ?? onEdit} aria-label={es ? 'Editar datos' : 'Edit service details'}><ChevronRight /></Button></div>
      <dl className="checkout-details-grid">
        <div className="checkout-detail-item"><CalendarDays aria-hidden /><div><dt>{es ? 'Día preferido' : 'Preferred Day'}</dt><dd>{day || (es ? 'Sin preferencia' : 'No preference')}{state.preferredTime && <><br />{state.preferredTime === 'morning' ? es ? 'Por la mañana' : 'Mornings' : es ? 'Por la tarde' : 'Afternoons'}</>}</dd></div></div>
        <div className="checkout-detail-item"><MapPin aria-hidden /><div><dt>{es ? 'Zona de servicio' : 'Service Area'}</dt><dd>ZIP {state.zip}<br />{state.address}</dd></div></div>
      </dl>
    </section>
    {founding && <section className="checkout-card checkout-membership"><Star aria-hidden /><div><h2 className="text-sm font-bold">{es ? 'Membresía' : 'Membership'}</h2><h3 className="mt-1 text-xs font-semibold">{es ? 'Beneficios de miembro fundador' : 'Founding Member Benefits'}</h3><p>{es ? 'Precio fijo de por vida · Adicional gratis en la visita 1 · Primera visita perfecta o gratis' : "Price locked for life · Free add-on on visit 1 · First visit perfect or it's free"}</p></div></section>}
    {(state.addOns.length > 0 || pricing.carWashSubtotal > 0 || pricing.freeAddons > 0) && <section className="checkout-card space-y-3 text-sm">
      {pricing.carWashSubtotal > 0 && <div className="flex justify-between gap-3"><span>{es ? 'Lavado del carro adicional' : 'Car Wash Add-On'}</span><strong>${pricing.carWashSubtotal.toFixed(2)}/{es ? 'mes' : 'mo'}</strong></div>}
      {state.addOns.map(key => { const a = catalog.data?.find(a => a.addon_key === key); return <div className="flex justify-between gap-3" key={key}><span>{es ? a?.display_name_es ?? a?.display_name : a?.display_name}<small className="block text-muted-foreground">{es ? 'Solo la primera visita' : 'First visit only'}</small></span><strong>${(state.addonPrices?.[key] ?? (a?.price_cents ?? 0) / 100).toFixed(2)}</strong></div>; })}
      {pricing.freeAddons > 0 && <p className="text-xs text-muted-foreground">{es ? `${pricing.freeAddons} adicional premium gratis cada mes` : `${pricing.freeAddons} free premium add-on${pricing.freeAddons > 1 ? 's' : ''} every month`}</p>}
    </section>}
    <section className="checkout-total"><div><h2>{es ? 'Total mensual' : 'Monthly Total'}</h2><p>{custom ? es ? 'Sin pago hoy' : 'No payment today' : <>{es ? '$0 hoy' : '$0 today'}<br />{state.billingPeriod === 'yearly' ? es ? 'Pago anual después de tu primera visita' : 'Annual payment after your first visit' : es ? 'Después de tu primera visita' : 'After your first visit'}: ${checkoutDueToday(state).toFixed(2)}{state.referralCode && <><br />{es ? 'Antes del crédito por referido confirmado' : 'Before confirmed referral credit'}</>}</>}</p></div><div className="checkout-total-price">{custom ? es ? 'Cotización' : 'Quote' : <>$<AnimatedNumber value={pricing.ongoing} format={n => n.toFixed(2)} /><small>/{es ? 'mes' : 'mo'}</small></>}</div></section>
  </div>;
}
