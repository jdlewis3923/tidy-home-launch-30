import { describe, expect, it, vi } from 'vitest';
import { transitionPaymentSchedule } from '../../supabase/functions/_shared/payment-schedule-transition';

describe('payment schedule transitions', () => {
  it.each([true, false])('persists hold=%s before synchronizing providers', async hold => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const resync = vi.fn().mockResolvedValue({ ok: true });
    await transitionPaymentSchedule({ rpc } as any, 'sub-test', hold, true, resync);
    expect(rpc).toHaveBeenCalledWith('set_payment_schedule_hold', { _subscription: 'sub-test', _hold: hold });
    expect(resync).toHaveBeenCalledWith('sub-test', true);
    expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(resync.mock.invocationCallOrder[0]);
  });
  it('does not claim or attempt provider completion when the hold write fails', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: new Error('write failed') });
    const resync = vi.fn();
    await expect(transitionPaymentSchedule({ rpc } as any, 'sub-test', true, false, resync)).rejects.toThrow('write failed');
    expect(resync).not.toHaveBeenCalled();
  });
});
