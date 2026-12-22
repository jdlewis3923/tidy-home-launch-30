import "@/styles/route-surfaces.css";
import { useEffect, useId, useState } from 'react';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import type { Stripe, StripeElementsOptions } from '@stripe/stripe-js';
import { Lock, Loader2 } from 'lucide-react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';

/** intentType 'setup' saves the card with no charge (the first charge comes after the first visit); 'payment' charges now. */
interface Props { stripe: Promise<Stripe | null>; clientSecret: string; returnUrl: string; onError?: (msg: string) => void; amountToday?: number; monthlyTotal?: number; intentType?: 'payment' | 'setup'; }
function appearance(): StripeElementsOptions['appearance'] {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => `hsl(${css.getPropertyValue(name).trim()})`;
  return { theme: 'flat', variables: { colorPrimary: token('--checkout-ink'), colorBackground: token('--checkout-paper'), colorText: token('--checkout-ink'), colorTextSecondary: token('--checkout-muted'), colorDanger: token('--destructive'), fontFamily: 'Poppins, system-ui, sans-serif', spacingUnit: '4px', borderRadius: '10px' }, rules: { '.Input': { border: `1px solid ${token('--checkout-border')}`, padding: '14px', boxShadow: 'none' }, '.Label': { fontSize: '13px', fontWeight: '500' } } };
}
function PayInner({ returnUrl, onError, monthlyTotal, intentSecret, intentType = 'payment' }: Omit<Props,'stripe'|'clientSecret'> & { intentSecret: string }) {
  const saveOnly = intentType === 'setup';
  const stripe = useStripe(); const elements = useElements(); const id = useId();
  const { language } = useLanguage(); const es = language === 'es';
  const [submitting, setSubmitting] = useState(false); const [ready, setReady] = useState(false);
  const [amountToday, setAmountToday] = useState<number | undefined>();
  useEffect(() => {
    let active = true;
    if (stripe && !saveOnly) stripe.retrievePaymentIntent(intentSecret).then(({ paymentIntent }) => {
      if (active && paymentIntent) setAmountToday(paymentIntent.amount / 100);
    }).catch(() => {});
    return () => { active = false; };
  }, [stripe, intentSecret, saveOnly]);
  // Stripe's own message is customer-safe and localized (e.g. "Your card was declined.", "Your postal code is incomplete.").
  const fail = (reason?: string | null) => { onError?.(reason?.trim() || (saveOnly ? (es ? 'No se pudo confirmar tu tarjeta. Revisa los datos e inténtalo de nuevo.' : 'Your card could not be confirmed. Check your card details and try again.') : es ? 'No se pudo confirmar el pago. Revisa los datos de tu tarjeta e inténtalo de nuevo.' : 'Payment could not be confirmed. Check your card details and try again.')); setSubmitting(false); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (!stripe || !elements || submitting) return;
    setSubmitting(true);
    try { const { error } = saveOnly ? await stripe.confirmSetup({ elements, confirmParams: { return_url: returnUrl } }) : await stripe.confirmPayment({ elements, confirmParams: { return_url: returnUrl } }); if (error) fail(error.type === 'card_error' || error.type === 'validation_error' ? error.message : (error.message ?? null)); } catch (e) { fail(e instanceof Error ? e.message : null); }
  };
  return <form id={id} onSubmit={submit} className="space-y-5">
    <div className="flex items-center gap-2 text-sm font-semibold"><Lock size={16} />{es ? 'Datos de pago' : 'Payment details'}</div>
    <PaymentElement onReady={() => setReady(true)} onLoadError={(e) => fail(e?.error?.message)} options={{ layout: 'tabs' }} />
    {saveOnly && <p className="text-center text-sm font-semibold" data-testid="card-timing-note">{es ? '$0 hoy. No se cobra nada hasta después de tu primera visita.' : '$0 today. Nothing is charged until after your first visit.'}</p>}
    <p className="text-center text-xs text-muted-foreground">{es ? 'Pago cifrado y protegido por Stripe.' : 'Encrypted payment, protected by Stripe.'}</p>
    {createPortal(<div className="checkout-bottom-bar fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur-xl"><div className="checkout-bottom-inner">
      {monthlyTotal != null && <div className="checkout-bottom-summary"><span>{es ? 'Total mensual' : 'Monthly total'}</span><strong>${monthlyTotal.toFixed(2)}/{es ? 'mes' : 'mo'}</strong></div>}
      <Button type="submit" form={id} disabled={!stripe || !ready || submitting} className="checkout-primary">{submitting ? <Loader2 className="animate-spin" /> : <Lock />}{submitting ? es ? 'Confirmando…' : 'Confirming…' : saveOnly ? es ? 'Confirmar mi visita' : 'Confirm my visit' : amountToday != null ? `${es ? 'Pagar' : 'Pay'} $${amountToday.toFixed(2)}` : es ? 'Pagar e iniciar membresía' : 'Pay & start membership'}</Button>
      <p className="checkout-bottom-cancel">{es ? 'Cancela cuando quieras.' : 'Cancel anytime.'}</p>
    </div></div>,document.body)}
  </form>;
}
export default function EmbeddedPaymentForm({ stripe, clientSecret, ...rest }: Props) {
  const { language } = useLanguage();
  return <section className="checkout-card"><Elements stripe={stripe} options={{ clientSecret, appearance: appearance(), loader: 'auto', locale: language === 'es' ? 'es' : 'en' }}><PayInner {...rest} intentSecret={clientSecret} /></Elements></section>;
}
