import { beforeEach, describe, expect, it, vi } from 'vitest';
import { leadEventId, metaReady, metaTrack, resetMetaForTest } from '@/lib/metaPixel';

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
});
