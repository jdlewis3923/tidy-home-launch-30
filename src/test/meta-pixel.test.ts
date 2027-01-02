import { beforeEach, describe, expect, it, vi } from 'vitest';
import { leadEventId, metaFunnelStep, metaReady, metaTrack, resetMetaForTest } from '@/lib/metaPixel';

describe('Meta pixel events', () => {
  let fbq: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    resetMetaForTest();
    sessionStorage.clear();
    fbq = vi.fn();
    (window as unknown as { fbq: unknown }).fbq = fbq;
  });

  it('holds events until the pixel is ready, then sends them in order', () => {
    metaTrack('PageView');
    metaTrack('ViewContent', { content_name: 'Founding membership' });
    expect(fbq).not.toHaveBeenCalled();
    metaReady();
    expect(fbq.mock.calls).toEqual([
      ['track', 'PageView'],
      ['track', 'ViewContent', { content_name: 'Founding membership' }],
    ]);
  });

  it('counts a redirect before the pixel is ready as one page view', () => {
    metaTrack('PageView');
    metaTrack('PageView');
    metaReady();
    expect(fbq).toHaveBeenCalledTimes(1);
  });

  it('sends a page view for each route change once ready', () => {
    metaReady();
    metaTrack('PageView');
    metaTrack('PageView');
    expect(fbq).toHaveBeenCalledTimes(2);
  });

  it('sends Lead once per reservation with value, currency and the shared event id', () => {
    metaReady();
    const id = leadEventId('abc-123');
    metaTrack('Lead', { value: 189, currency: 'USD' }, id);
    metaTrack('Lead', { value: 189, currency: 'USD' }, id);
    expect(fbq).toHaveBeenCalledTimes(1);
    expect(fbq).toHaveBeenCalledWith('track', 'Lead', { value: 189, currency: 'USD' }, { eventID: 'res-abc-123' });
  });

  it('does not resend the same reservation Lead after a reload in the same session', () => {
    metaReady();
    metaTrack('Lead', {}, leadEventId('r1'));
    resetMetaForTest();
    metaReady();
    metaTrack('Lead', {}, leadEventId('r1'));
    expect(fbq).toHaveBeenCalledTimes(1);
  });

  it('sends InitiateCheckout once per session and ReserveStep once per step, with services, src and lang', () => {
    metaReady();
    metaFunnelStep('services', 2, { src: 'meta-ad', lang: 'es' });
    metaFunnelStep('sizes', 3, { services: ['lawn', 'cleaning'], src: 'meta-ad', lang: 'es' });
    metaFunnelStep('services', 2, { src: 'meta-ad', lang: 'es' });
    expect(fbq.mock.calls).toEqual([
      ['track', 'InitiateCheckout', { src: 'meta-ad', lang: 'es', currency: 'USD' }],
      ['trackCustom', 'ReserveStep', { step: 'services', step_number: 2, src: 'meta-ad', lang: 'es' }],
      ['trackCustom', 'ReserveStep', { step: 'sizes', step_number: 3, content_category: 'cleaning,lawn', src: 'meta-ad', lang: 'es' }],
    ]);
  });

  it('does not repeat funnel steps after a reload in the same session', () => {
    metaReady();
    metaFunnelStep('price', 4, {});
    resetMetaForTest();
    metaReady();
    metaFunnelStep('price', 4, {});
    expect(fbq).toHaveBeenCalledTimes(2);
  });
});
