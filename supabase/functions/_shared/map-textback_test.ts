import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { openTextBackConversation, recordTextBack } from './map-textback.ts';
import type { MapDB, MapMessage } from './map-worker.ts';

// The database's own rules: sender types and alert levels it accepts.
const SENDERS = ['customer', 'ai', 'admin', 'pro'], LEVELS = ['action', 'warning', 'critical'];
type Row = Record<string, unknown>;
function fakeDb(existing: Row | null) {
  const rows: Record<string, Row[]> = {};
  const from = (table: string) => {
    const write = (row: Row) => {
      const bad = (table === 'support_messages' && !SENDERS.includes(String(row.sender_type))) || (table === 'admin_alerts' && !LEVELS.includes(String(row.level)));
      if (!bad) (rows[table] ??= []).push(row);
      const out = { data: bad ? null : { id: 'new-conv' }, error: bad ? { message: 'rejected' } : null };
      return Object.assign(Promise.resolve(out), { select: () => ({ single: () => Promise.resolve(out) }) });
    };
    const q: Row = { insert: write, upsert: write, maybeSingle: () => Promise.resolve({ data: existing, error: null }) };
    for (const k of ['select', 'eq', 'order', 'limit']) q[k] = () => q;
    return q;
  };
  return { db: { from } as unknown as MapDB, rows };
}
const note = (is_test: boolean) => ({ id: 'm1', is_test, parsed: { caller: 'Maria', phone: '+18554760952', language: 'en' } }) as unknown as MapMessage;
const phone = '+18554760952';

Deno.test('a sent text-back joins the existing conversation and leaves a digest note', async () => {
  const { db, rows } = fakeDb({ id: 'conv-1' });
  const convId = await openTextBackConversation(db, note(false), phone, 'How much?');
  await recordTextBack(db, note(false), { convId, phone, request: 'How much?', reply: '$348 a month.', status: 'sent', sid: 'SM1' });
  assertEquals(rows.support_conversations, undefined);
  assertEquals(rows.support_messages.map((r) => [r.conversation_id, r.direction, r.sender_type, r.twilio_sid ?? null]), [['conv-1', 'inbound', 'customer', null], ['conv-1', 'outbound', 'ai', 'SM1']]);
  assertEquals([rows.admin_alerts[0].tier, rows.admin_alerts[0].resolved_at], ['digest', undefined]);
  assertEquals(rows.integration_logs, undefined);
});
Deno.test('a queued text-back says so in the conversation', async () => {
  const { db, rows } = fakeDb(null);
  await recordTextBack(db, note(false), { convId: await openTextBackConversation(db, note(false), phone, 'q'), phone, request: 'q', reply: 'Hi', status: 'queued_for_texting_window' });
  assertEquals(String(rows.support_messages[1].body).startsWith('[queued for next send window] '), true);
});
Deno.test('a test note is labeled a test and never reaches the owner', async () => {
  const { db, rows } = fakeDb(null);
  await recordTextBack(db, note(true), { convId: await openTextBackConversation(db, note(true), phone, 'q'), phone, request: 'q', reply: 'Hi', status: 'test_not_sent' });
  assertEquals(rows.support_conversations[0].customer_name, 'TEST QA');
  assertEquals(typeof rows.admin_alerts[0].resolved_at, 'string');
  assertEquals((rows.admin_alerts[0].context as Row).is_test, true);
});
