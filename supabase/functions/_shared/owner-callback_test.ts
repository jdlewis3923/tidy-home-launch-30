import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { raiseCallback, spanishTextFailed, type CallbackLead } from './owner-callback.ts';
Deno.env.delete('LOVABLE_API_KEY');
const lead = (o: Partial<CallbackLead> = {}): CallbackLead => ({ id: 'a', first_name: 'Ana', last_name: 'Ruiz', phone: '+13055550188', zip: '33183', lang: 'es', details: { services_answer: 'Limpieza de casa' }, ...o });
function fake(row: CallbackLead | null, stopped = false) {
  // deno-lint-ignore no-explicit-any
  const saved: any[] = [];
  // deno-lint-ignore no-explicit-any
  const db = { from: (t: string) => { const q: any = { upsert: (r: unknown) => { saved.push(r); return Promise.resolve({ error: null }); }, maybeSingle: () => Promise.resolve({ data: row }), then: (f: (v: unknown) => unknown) => Promise.resolve({ data: t === 'contacts' && stopped ? [{ id: 1 }] : [] }).then(f) }; for (const k of ['select', 'eq', 'order', 'limit']) q[k] = () => q; return q; } };
  return { db, saved };
}
Deno.test('an undelivered text to a Spanish lead raises one owner alert with the Sales Assist link', async () => {
  const { db, saved } = fake(lead()); await spanishTextFailed(db, '+13055550188', 30006);
  assertEquals(saved.length, 1); assertEquals(saved[0].action_url, '/admin/sales-assist?lead=a'); assertStringIncludes(saved[0].what, '+13055550188');
});
Deno.test('no alert for English leads, STOP, or opted-out numbers', async () => {
  for (const [l, code, stop] of [[lead({ lang: 'en' }), 30006, false], [lead(), 21610, false], [lead(), 30006, true], [null, 30006, false]] as const) { const { db, saved } = fake(l, stop); await spanishTextFailed(db, '+13055550188', code); assertEquals(saved.length, 0); }
});
Deno.test('the alert carries every verified price for the size', async () => {
  const { db, saved } = fake(null); await raiseCallback(db, { lead: lead(), reason: 'asked_for_call', asked: '¿Me pueden llamar?', facts: { zip: '33183', services: ['cleaning'], home_sqft: 3200, bathrooms: 4 } });
  for (const s of ['$425', '$782', '$1,396', '3,200 sq ft', '¿Me pueden llamar?', '33183']) assertStringIncludes(saved[0].body, s);
  assertStringIncludes(saved[0].why_today, '$425');
});
