import { expect, it } from 'vitest';
import { messageIdentity } from '../../supabase/functions/_shared/message-identity';
it('uses the same lifecycle identity across retries and refreshes', () => {
  expect([0, 1, 2].map(() => messageIdentity('lifecycle', 'queue-123', 'visit_complete'))).toEqual([
    'lifecycle:queue-123:visit_complete', 'lifecycle:queue-123:visit_complete', 'lifecycle:queue-123:visit_complete',
  ]);
});
it('distinguishes pay weeks without inventing a message per cron run', () => {
  expect(messageIdentity('pro-pay', 999000001, '2026-10-26')).toBe('pro-pay:999000001:2026-10-26');
  expect(messageIdentity('pro-pay', 999000001, '2026-11-02')).not.toBe(messageIdentity('pro-pay', 999000001, '2026-10-26'));
});
it('keeps each member notification and its template separate', () => {
  expect(messageIdentity('member-notification', 'notification-1', 'visit_complete')).not.toBe(messageIdentity('member-notification', 'notification-2', 'visit_complete'));
});