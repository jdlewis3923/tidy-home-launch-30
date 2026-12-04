import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDeferredNotice } from '@/components/DeferredNotices';

const Notice = () => null;
beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('deferred notification download recovery', () => {
  it('does not download before activation', async () => {
    const load = vi.fn().mockResolvedValue(Notice);
    const { result } = renderHook(() => useDeferredNotice(load, false));
    await act(async () => {});
    expect(load).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
  });

  it('contains a failed download and recovers on the automatic retry', async () => {
    const load = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch dynamically imported module'))
      .mockResolvedValue(Notice);
    const { result } = renderHook(() => useDeferredNotice(load, true));
    await act(async () => {});
    expect(result.current).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
    expect(result.current).toBe(Notice);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('bounds retries, keeps the other renderer available, and retries after reconnecting', async () => {
    const broken = vi.fn().mockRejectedValue(new TypeError('Network unavailable'));
    const healthy = vi.fn().mockResolvedValue(Notice);
    const { result } = renderHook(() => [useDeferredNotice(broken, true), useDeferredNotice(healthy, true)]);
    await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
    expect(broken).toHaveBeenCalledTimes(3);
    expect(result.current).toEqual([null, Notice]);
    broken.mockResolvedValue(Notice);
    await act(async () => { fireEvent(window, new Event('online')); });
    expect(result.current).toEqual([Notice, Notice]);
    expect(broken).toHaveBeenCalledTimes(4);
  });

  it('cancels retries when unmounted', async () => {
    const load = vi.fn().mockRejectedValue(new TypeError('Network unavailable'));
    const { unmount } = renderHook(() => useDeferredNotice(load, true));
    await act(async () => {});
    unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
    expect(load).toHaveBeenCalledTimes(1);
  });
});