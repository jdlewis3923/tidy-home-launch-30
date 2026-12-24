// Sales desk lines for the owner's 9 AM / 9 PM report. Real customers only (tests excluded).
import { objectionTally, OBJECTION_LABEL, salesKpis, type Objection } from './sales-rules.ts';

// deno-lint-ignore no-explicit-any
type DB = any;
type Item = { text: string; url?: string; label?: string };
const money = (c: number | null | undefined) => (c ? `$${Math.round(c / 100).toLocaleString('en-US')}` : '—');
const SITE = 'https://jointidy.co';

export async function salesDeskSections(db: DB, edition: 'today' | 'tonight') {
  const since = new Date(Date.now() - (edition === 'tonight' ? 24 : 24) * 3600000).toISOString();
  const { data: rows } = await db.from('sales_conversations').select('*').eq('is_test', false).gte('updated_at', since).order('callback_priority', { ascending: false }).limit(100);
  const all = rows ?? [];
  const sections: { title: string; red?: boolean; items: Item[] }[] = [];
  if (!all.length) return [{ title: 'Sales desk', items: [{ text: 'No customer conversations in the last 24 hours.' }] }];

  const booked = all.filter((r: { booked: boolean }) => r.booked).length;
  const sales = all.filter((r: { stage: string }) => r.stage !== 'support');
  const t = objectionTally(sales.flatMap((r: { objections: Objection[] }) => (r.objections ?? []).map((o) => ({ objection_type: o.type, objection_source: o.source, objection_resolved: o.resolved }))));
  const fmt = (o: Record<string, number>) => Object.entries(o).map(([k, n]) => `${n} ${OBJECTION_LABEL[k] ?? k}`).join(', ') || 'none';
  const scored = all.filter((r: { quality: { overall?: number } | null }) => r.quality?.overall);
  const avg = scored.length ? (scored.reduce((s: number, r: { quality: { overall: number } }) => s + r.quality.overall, 0) / scored.length).toFixed(1) : null;
  const items: Item[] = [
    { text: `${sales.length} sales conversations · ${booked} booked${avg ? ` · quality ${avg}/5 (${scored.length} scored)` : ''}` },
    { text: `Objections they said: ${fmt(t.stated)}. Objections inferred: ${fmt(t.inferred)}. Resolved ${t.resolved}, still open ${t.open}.` },
  ];
  sections.push({ title: 'Sales desk · last 24 hours', items });

  // Where revenue is won or lost (last 30 days). Booked, activated and paid stay separate: a booking is not revenue.
  try {
    const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
    const [{ data: r30 }, { count: fuBooked }, { data: res }, { data: subs }, { data: spend }] = await Promise.all([
      db.from('sales_conversations').select('in_area, stage, quote_monthly_cents, booked, explicit_decline, objections, first_inquiry_at, booked_at, followups_sent').eq('is_test', false).gte('created_at', since30).limit(1000),
      db.from('sales_followups').select('*', { count: 'exact', head: true }).eq('led_to_booking', true).gte('created_at', since30),
      db.from('reservations').select('id, src, subscription_id').eq('is_test_row', false).gte('created_at', since30).limit(2000),
      db.from('subscriptions').select('id, card_confirmed_at, first_charge_at, monthly_total_cents, status').eq('is_test', false).limit(2000),
      db.from('app_settings').select('value').eq('key', 'ad_spend').maybeSingle(),
    ]);
    const bySrc: Record<string, number> = {}; const subSrc = new Map<string, string>();
    for (const r of res ?? []) { const k = r.src || 'direct'; bySrc[k] = (bySrc[k] ?? 0) + 1; if (r.subscription_id) subSrc.set(r.subscription_id, k); }
    const k = salesKpis({
      rows: (r30 ?? []) as never, followupBookings: fuBooked ?? 0, bookingsBySource: bySrc,
      subs: (subs ?? []).map((x: { id: string; card_confirmed_at: string | null; first_charge_at: string | null; monthly_total_cents: number | null; status: string | null }) => ({ ...x, src: subSrc.get(x.id) ?? 'unknown' })),
      spendCents: Number(spend?.value?.total_cents ?? 0),
    });
    const pct = (v: number | null) => (v === null ? '—' : `${v}%`);
    const src = (o: Record<string, number>) => Object.entries(o).map(([a, n]) => `${a} ${n}`).join(', ') || 'none';
    sections.push({ title: 'Revenue funnel · last 30 days', items: [
      { text: `Qualified in-area leads: ${k.qualifiedLeads} · quote-to-booking ${pct(k.quoteToBookingPct)} (${k.bookedQuoted}/${k.quoted}) · objections resolved ${pct(k.objectionResolutionPct)} (${k.objections})` },
      { text: `Follow-up-to-booking ${pct(k.followupToBookingPct)} (${k.followedUp} followed up) · median inquiry-to-booking ${k.medianHoursToBooking === null ? '—' : `${k.medianHoursToBooking} h`}` },
      { text: `Bookings by source: ${src(k.bookingsBySource)} · first paid visits by source: ${src(k.paidBySource)}` },
      { text: `Activated members (card confirmed): ${k.activatedMembers} · paid members (first charge done): ${k.paidMembers} · cost per paying member: ${k.costPerPayingMemberCents === null ? '— (no paid members yet)' : money(k.costPerPayingMemberCents)} on ${money(Number(spend?.value?.total_cents ?? 0))} ad spend${spend?.value?.through ? ` through ${spend.value.through}` : ''}` },
      { text: `Pipeline MRR (open in-area quotes): ${money(k.pipelineMrrCents)} · activated MRR: ${money(k.activatedMrrCents)} · paid MRR: ${money(k.paidMrrCents)}` },
    ] });
  } catch (e) {
    sections.push({ title: 'Revenue funnel · last 30 days', red: true, items: [{ text: `Funnel KPIs failed: ${(e as Error).message}` }] });
  }

  // Customers who asked for a call come first, separate from proactive follow-ups.
  const asked = all.filter((r: { callback_requested: boolean; booked: boolean }) => r.callback_requested && !r.booked);
  if (asked.length) sections.push({ title: 'Asked to speak with someone', red: true, items: asked.map((r: { customer_name: string | null; phone: string | null; unanswered_question: string | null }) => ({ text: `${r.customer_name ?? 'Customer'} …${(r.phone ?? '').slice(-4)}${r.unanswered_question ? ` · their question: ${r.unanswered_question}` : ''}` })) });

  // Missed opportunities with the fix (nightly scoring).
  const missed = scored.filter((r: { missed_opportunity: string | null; booked: boolean }) => r.missed_opportunity && !r.booked).slice(0, 4);
  if (missed.length) sections.push({ title: 'Missed sales opportunities', items: missed.map((r: { customer_name: string | null; phone: string | null; missed_opportunity: string; recommendation: string | null; quality: { overall: number } }) => ({ text: `${r.customer_name ?? `…${(r.phone ?? '').slice(-4)}`} (${r.quality.overall}/5): ${r.missed_opportunity}${r.recommendation ? ` Fix: ${r.recommendation}` : ''}` })) });

  // Callback priority: buying intent x membership value, open sales only.
  const cb = sales.filter((r: { booked: boolean; explicit_decline: boolean; in_area: boolean | null; callback_priority: number | null; callback_requested: boolean }) => !r.booked && !r.explicit_decline && !r.callback_requested && r.in_area !== false && (r.callback_priority ?? 0) >= 40).slice(0, 5);
  if (cb.length) sections.push({ title: 'Highest-value open leads (not requested; call priority)', items: cb.map((r: { customer_name: string | null; phone: string | null; services: string[]; home_size: string | null; quote_monthly_cents: number | null; membership_value_cents: number | null; intent: string | null; callback_priority: number; analysis: { next_best_action?: string } | null }) => ({ text: `${r.customer_name ?? 'Customer'} …${(r.phone ?? '').slice(-4)} · ${r.services.join(' + ') || '?'}${r.home_size ? ` · ${r.home_size}` : ''} · quoted ${money(r.quote_monthly_cents)}/mo (~${money(r.membership_value_cents)}/yr) · intent ${r.intent} · priority ${r.callback_priority}${r.analysis?.next_best_action ? ` · Next: ${r.analysis.next_best_action}` : ''}` })) });

  // Out-of-area demand (ZIP, services, value); waitlist only with their yes.
  const ooa = all.filter((r: { in_area: boolean | null; zip: string | null }) => r.in_area === false);
  if (ooa.length) sections.push({ title: 'Out-of-area demand', items: ooa.slice(0, 6).map((r: { zip: string | null; services: string[]; quote_monthly_cents: number | null; waitlist_consent: boolean }) => ({ text: `${r.zip ?? 'ZIP unknown'} · ${r.services.join(' + ') || '?'}${r.quote_monthly_cents ? ` · ~${money(r.quote_monthly_cents)}/mo` : ''} · ${r.waitlist_consent ? 'agreed to the interest list' : 'not on the list (no yes yet)'}` })) });

  // Follow-ups and booking recoveries waiting on the owner's approval of the wording.
  const [{ data: fu }, { data: rec }] = await Promise.all([
    db.from('sales_followups').select('kind, body, status, conversation_id').eq('status', 'preview').gte('created_at', since).limit(5),
    db.from('sales_recoveries').select('first_name, zip, status, body, failure').eq('is_test', false).gte('created_at', since).limit(5),
  ]);
  const pending: Item[] = [
    ...(fu ?? []).map((f: { kind: string; body: string }) => ({ text: `Follow-up (${f.kind}) ready, not sent: "${f.body}"` })),
    ...(rec ?? []).map((r: { first_name: string | null; zip: string | null; status: string; body: string | null; failure: string | null }) => ({ text: `Booking error · ${r.first_name ?? 'Customer'} (${r.zip ?? '?'}) · ${r.status}${r.body ? ` · text ready: "${r.body}"` : ' · no text consent: call or email'}` })),
  ];
  if (pending.length) sections.push({ title: 'Sales desk · waiting on you', items: pending });

  // Monday morning: this week's learning, for approval.
  if (edition === 'today' && new Date().toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short' }) === 'Mon') {
    const { data: learn } = await db.from('sales_learning').select('summary, recommendations, status').order('week_start', { ascending: false }).limit(1).maybeSingle();
    if (learn?.recommendations?.length) sections.push({ title: 'Sales learning · recommendations for your approval', items: (learn.recommendations as { change: string; why: string }[]).slice(0, 5).map((r) => ({ text: `${r.change} — ${r.why}` })) });
  }
  return sections.map((s) => ({ ...s, items: s.items.map((i) => ({ url: `${SITE}/admin/command`, label: 'Open', ...i })) }));
}

/** Finished conversations, full log (owner rule: one log per finished conversation, including what Tidy said). */
export async function finishedConversationLogs(db: DB, sinceIso: string, max = 6) {
  const { data: rows } = await db.from('sales_conversations').select('conversation_id, customer_name, phone, quality_scored_at').eq('is_test', false).gte('quality_scored_at', sinceIso).limit(max);
  const out: { title: string; items: Item[] }[] = [];
  for (const r of rows ?? []) {
    const { data: msgs } = await db.from('support_messages').select('sender_type, body, created_at').eq('conversation_id', r.conversation_id).order('created_at', { ascending: true }).limit(30);
    out.push({ title: `Conversation log · ${r.customer_name ?? 'Customer'} …${(r.phone ?? '').slice(-4)}`, items: (msgs ?? []).map((m: { sender_type: string; body: string; created_at: string }) => ({ text: `${m.sender_type === 'customer' ? 'Customer' : 'Tidy'}: ${m.body}` })) });
  }
  return out;
}
