import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CarFront, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { CAR_DETAIL_ONCE_PRICES, SIZE_LABELS, type CanonSize } from '@/lib/pricing-canon';
import { useServiceScope, txt } from '@/lib/serviceScope';

type Status = { ok: boolean; eligible: boolean; car_open: boolean; orders: { id: string; size: number; status: string; price_cents: number }[] };

/** Full Detail, anytime: a one-time car job any member can order. Shown only once car care is operating. */
export default function FullDetailOrder() {
  const { language, t } = useLanguage(); const es = language === 'es';
  const { toast } = useToast(); const qc = useQueryClient();
  const [size, setSize] = useState<CanonSize>(1);
  const scope = useServiceScope();
  const status = useQuery({
    queryKey: ['car_detail_order_status'],
    queryFn: async () => { const { data, error } = await supabase.functions.invoke('car-detail-order', { body: { action: 'status' } }); if (error) throw error; return data as Status; },
  });
  const order = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.functions.invoke('car-detail-order', { body: { size } }); if (error || !data?.ok) throw new Error(data?.error ?? 'order_failed'); return data; },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['car_detail_order_status'] }); toast({ title: es ? 'Detallado completo confirmado' : 'Full detail confirmed', description: es ? 'Te confirmaremos el día en cuanto tu Pro esté programado.' : 'We will confirm the day as soon as your Pro is scheduled.' }); },
    onError: () => toast({ variant: 'destructive', title: es ? 'No pudimos completar el pedido' : "We couldn't complete the order", description: es ? 'No se hizo ningún cargo. Revisa tu tarjeta o escríbenos.' : 'Nothing was charged. Check your card or contact us.' }),
  });
  if (!status.data?.eligible || !status.data.car_open) return null;
  const active = status.data.orders.find(o => ['pending', 'paid', 'scheduled'].includes(o.status));
  const rows = (scope.data ?? []).filter(r => r.service === 'car_detail' && r.section === 'included');
  return (
    <div className="checkout-card" data-testid="full-detail-order">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink"><CarFront className="h-4 w-4 text-[hsl(var(--primary))]" />{es ? 'Detallado completo, cuando quieras' : 'Full Detail, anytime'}</h2>
      <p className="mt-2 text-sm text-ink-soft">{es ? 'Servicio de pago único. Incluye todo lo del lavado, más:' : 'A one-time service. Everything in the wash, plus:'}</p>
      {rows.length > 0 && <ul className="mt-3 grid gap-1.5 text-sm text-ink sm:grid-cols-2">{rows.map(r => <li key={r.id}>✓ {txt(r, language)}</li>)}</ul>}
      {active ? <p className="mt-4 text-sm font-semibold text-ink" role="status">{active.status === 'scheduled' ? (es ? 'Tu detallado completo está programado. Revisa tus visitas.' : 'Your full detail is scheduled. See your visits.') : (es ? 'Tu detallado completo está confirmado. Te avisaremos el día.' : 'Your full detail is confirmed. We will tell you the day.')}</p> : <>
        <div className="mt-4 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={es ? 'Tamaño del vehículo' : 'Vehicle size'}>
          {([1, 2, 3] as const).map(s => <Button key={s} type="button" variant={size === s ? 'default' : 'outline'} role="radio" aria-checked={size === s} onClick={() => setSize(s)} className="h-auto flex-col items-start py-3 text-left"><span className="text-sm font-semibold">{t(SIZE_LABELS.detailing[s])}</span><span className="text-sm">${CAR_DETAIL_ONCE_PRICES[s]}</span></Button>)}
        </div>
        <Button className="mt-4" disabled={order.isPending} onClick={() => order.mutate()}>{order.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{es ? `Pedir detallado completo · $${CAR_DETAIL_ONCE_PRICES[size]}` : `Order full detail · $${CAR_DETAIL_ONCE_PRICES[size]}`}</Button>
        <p className="mt-2 text-xs text-ink-soft">{es ? 'Se cobra hoy a tu tarjeta guardada. Te confirmamos el día.' : 'Charged today to your card on file. We confirm the day with you.'}</p>
      </>}
    </div>
  );
}
