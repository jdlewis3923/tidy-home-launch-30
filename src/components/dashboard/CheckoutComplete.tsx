import { openTidyChat } from '@/lib/chatLauncher';
import { Link } from 'react-router-dom';
import { Check, CalendarDays, UserRound, ArrowRight, Loader2, ReceiptText } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useDashboardData } from '@/lib/dashboard-data';
import { Button } from '@/components/ui/button';
import CheckoutShell from './CheckoutShell';

export default function CheckoutComplete({ status }: { status?: 'verifying' | 'succeeded' | 'processing' | 'failed' }) {
  const { language } = useLanguage(); const es = language === 'es';
  const data = useDashboardData();
  const confirmed = status === 'succeeded' || (!status && data.subscription?.status === 'active' && !!data.subscription.stripe_subscription_id);
  const failed = status === 'failed';
  const title = failed ? es ? 'Revisa tu pago' : 'Check Your Payment' : confirmed ? es ? `¡Todo listo${data.firstName ? `, ${data.firstName}` : ''}!` : `You're all set${data.firstName ? `, ${data.firstName}` : ''}!` : es ? 'Confirmando tu pago' : 'Confirming Your Payment';
  return <CheckoutShell current={confirmed ? 5 : 4} title={title} subtitle={failed ? es ? 'No se pudo confirmar el pago. Inténtalo de nuevo.' : 'Payment could not be confirmed. Please try again.' : confirmed ? es ? 'Tu hogar, atendido.' : 'Your home, handled.' : es ? 'Esperando la confirmación de pago.' : 'Waiting for payment confirmation.'}>
    <div className="text-center">
      {confirmed && <div className="checkout-confetti" aria-hidden>{Array.from({length:24},(_,i) => <span key={i} style={{ '--confetti-x': `${Math.cos(i * Math.PI / 12) * (90 + (i % 4) * 12)}px`, '--confetti-y': `${Math.sin(i * Math.PI / 12) * 80 - 35}px` } as React.CSSProperties} />)}</div>}
      <div className="checkout-complete-check">{confirmed ? <Check strokeWidth={3} /> : <Loader2 className="animate-spin" />}</div>
      <h2 className="text-xl font-bold">{confirmed ? es ? 'Tu membresía está activa.' : 'Your membership is active.' : failed ? es ? 'Revisa los datos de tu tarjeta.' : 'Check your card details.' : es ? 'Tu confirmación aparecerá aquí.' : 'Your confirmation will appear here.'}</h2>
      {confirmed && <div className="mt-7 space-y-4 text-left">
        <section className="checkout-card flex items-start gap-3"><CalendarDays className="shrink-0 text-primary" /><div><h3 className="font-semibold">{es ? 'Tu primera visita' : 'Your first visit'}</h3><p className="mt-2 text-sm text-muted-foreground">{data.nextVisit ? `${new Date(`${data.nextVisit.visit_date}T12:00:00`).toLocaleDateString(es ? 'es-US' : 'en-US', { weekday:'long', month:'long', day:'numeric' })} · ${data.nextVisit.time_window}` : es ? 'Estamos confirmando tu día y horario. Aparecerán en tu cuenta.' : 'We’re confirming your day and window. They’ll appear in your account.'}</p></div></section>
        <section className="checkout-card flex items-start gap-3"><UserRound className="shrink-0 text-primary" /><div><h3 className="font-semibold">{es ? 'Tu Pro' : 'Your Pro'}</h3><p className="mt-2 text-sm text-muted-foreground">{data.nextVisit?.crew_name || (es ? 'Los datos de tu Pro aparecerán al confirmar la asignación.' : 'Your Pro’s details will appear when the assignment is confirmed.')}</p></div></section>
        <section className="checkout-card flex items-start gap-3"><ReceiptText className="shrink-0 text-primary" /><div><h3 className="font-semibold">{es ? 'Próximos pasos' : 'Next steps'}</h3><p className="mt-2 text-sm text-muted-foreground">{es ? 'Revisa tu horario, guarda los datos de acceso y administra tu plan desde tu cuenta.' : 'Review your schedule, save access details, and manage your plan from your dashboard.'}</p></div></section>
      </div>}
      <Button asChild className="checkout-primary mt-7"><Link to={failed ? '/dashboard/plan' : '/dashboard'}>{failed ? es ? 'Intentar de nuevo' : 'Try again' : es ? 'Ir a mi cuenta' : 'Go to my dashboard'}<ArrowRight /></Link></Button>
      <p className="mt-5 text-xs text-muted-foreground"><button type="button" className="underline" onClick={() => openTidyChat({ kind: failed ? 'payment_error' : 'checkout_complete', step: 'complete' })}>{es ? 'Chatea con nosotros' : 'Chat with us'}</button></p>
    </div>
  </CheckoutShell>;
}