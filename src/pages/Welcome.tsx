import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { pushEvent } from '@/lib/tracking';
import { clearPromo } from '@/lib/promo';
import { getStripe } from '@/lib/stripe-client';
import CheckoutComplete from '@/components/dashboard/CheckoutComplete';

type Status = 'verifying' | 'succeeded' | 'processing' | 'failed';
export default function Welcome() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState<Status | undefined>('verifying');
  useEffect(() => {
    let active = true;
    clearPromo();
    const secret = params.get('payment_intent_client_secret');
    pushEvent('welcome_view', { payment_intent: params.get('payment_intent') ?? null });
    // Card saved with no charge (first charge after the first visit): Stripe returns a setup confirmation instead.
    const setupSecret = params.get('setup_intent_client_secret');
    if (!secret && setupSecret) {
      (async () => {
        try {
          const stripe = await getStripe();
          if (!stripe) { if (active) setStatus('processing'); return; }
          const { setupIntent } = await stripe.retrieveSetupIntent(setupSecret);
          if (!active) return;
          if (setupIntent?.status === 'succeeded') { setStatus('succeeded'); pushEvent('subscription_card_confirmed', { setup_intent: setupIntent.id }); }
          else setStatus(setupIntent?.status === 'processing' ? 'processing' : 'failed');
        } catch { if (active) setStatus('processing'); }
      })();
      return () => { active = false; };
    }
    if (!secret) { setStatus(undefined); return; }
    (async () => {
      try {
        const stripe = await getStripe();
        if (!stripe) { if (active) setStatus('processing'); return; }
        const { paymentIntent } = await stripe.retrievePaymentIntent(secret);
        if (!active) return;
        if (paymentIntent?.status === 'succeeded') {
          setStatus('succeeded');
          pushEvent('subscription_payment_succeeded', { payment_intent: paymentIntent.id });
        } else if (paymentIntent?.status === 'processing') setStatus('processing');
        else setStatus('failed');
      } catch { if (active) setStatus('processing'); }
    })();
    return () => { active = false; };
  }, [params]);
  return <CheckoutComplete status={status} />;
}
