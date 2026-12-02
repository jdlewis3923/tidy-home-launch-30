/** Read the real function response, never render transport or provider errors. */
export async function checkoutErrorDetails(error: unknown, data?: { error?: string } | null): Promise<string> {
  if (error && typeof error === 'object' && 'context' in error && error.context instanceof Response) {
    try { const body = await error.context.clone().json(); return String(body.error ?? 'checkout_unavailable'); } catch { return 'checkout_unavailable'; }
  }
  return data?.error ?? 'checkout_unavailable';
}
export function checkoutErrorMessage(code: string, lang: string): string {
  if (code === 'lawn_unverified' || code === 'lawn_requires_verification') return lang === 'es'
    ? 'Necesitamos confirmar la medida de tu césped antes del pago. Tu reserva sigue guardada y no se hizo ningún cargo.'
    : 'We need to confirm your lawn measurement before payment. Your reservation is still held and nothing has been charged.';
  if (code === 'member_guide_acceptance_required' || code === 'scope_acceptance_required') return lang === 'es'
    ? 'Confirma los acuerdos de servicio e inténtalo de nuevo.'
    : 'Please confirm the service agreements and try again.';
  return lang === 'es' ? 'No pudimos abrir el pago seguro. Inténtalo de nuevo o escríbenos para ayudarte.' : 'We couldn’t open secure payment. Please try again or text us for help.';
}