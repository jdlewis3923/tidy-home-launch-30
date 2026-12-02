import { describe, expect, it } from 'vitest';
import { checkoutErrorDetails } from '../lib/checkout-error';
describe('Checkout error response', () => {
  it('reads the actual 409 gate instead of the transport message', async () => {
    const error = {message:'Edge Function returned a non-2xx status code', context:new Response(JSON.stringify({error:'lawn_unverified'}), {status:409})};
    expect(await checkoutErrorDetails(error)).toBe('lawn_unverified');
  });
  it('handles non-JSON failures without leaking response text', async () => {
    expect(await checkoutErrorDetails({context:new Response('private provider failure', {status:500})})).toBe('checkout_unavailable');
  });
});