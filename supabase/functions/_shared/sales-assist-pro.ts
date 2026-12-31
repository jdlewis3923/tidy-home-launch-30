import './http.ts'; // bounds every outbound call in this invocation (timeouts)
// Tidy — Sales Assist, PRO mode (owner, 31 Dec 2026). Same live-call copilot, but for calls with
// Pro applicants and partner cleaning/lawn/car businesses (leads with details.pro_prospect = true).
// Answers ANY question a Pro asks, grounded only in Tidy's locked Pro terms below. Owner-only
// decisions (team/crew rates, exclusivity, minimums, pay changes) come back as needs_owner.
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { vendorFetch } from './http.ts';
import type { AssistAnswer, AssistOptions, AssistTurn } from './sales-assist.ts';

const GATEWAY = 'https://ai.gateway.lovable.dev/v1/chat/completions';
const MODEL = 'google/gemini-3.8-flash';

export const isProLead = (lead: Record<string, unknown> | null) => {
  const d = (lead?.details ?? {}) as Record<string, unknown>;
  return d.pro_prospect === true || d.pro_prospect === 'true' || typeof d.applicant_id === 'string' || lead?.source === 'pro_outreach';
};

/** Locked Pro terms of record (pay card 27 Dec 2026, contractor comp 6 Oct 2026, car rates 3 Dec 2026, recruiting playbook v2 30 Dec 2026). */
export const PRO_TERMS = `
WHO TIDY IS: Tidy Home Concierge, a home-services membership company (house cleaning, lawn care, car care) serving Pinecrest (33156), Kendall (33183) and Kendall West (33186) in Miami. Tidy finds the customers and handles marketing, sales, booking, billing and customer care. Pros do the service.

THE PARTNERSHIP: independent professionals and independent businesses (1099), never employees. They keep their own business, their own customers and their own prices outside Tidy. No lead fees, no exclusivity, nothing paid to Tidy. They choose the days, hours and ZIPs they offer; visits booked inside that availability are committed. Routes are close-knit inside the three ZIPs (less driving around town). Routes are matched to language: fluent English OR Spanish is enough. No LLC required to apply.

CLEANING PAY PER VISIT (by home size; the same whether the member books monthly, every 2 weeks or weekly):
- Size 1, up to 1,400 sq ft: $56
- Size 2, 1,400-2,200 sq ft: $76
- Size 3, 2,200-3,200 sq ft: $112
- Estate, 3,200-4,800 sq ft: $170 (one Pro, two arrival windows). First visit to an Estate home pays $255.
- Estate Plus, 4,800-7,000 sq ft: $238 total for a 2-Pro team ($119 each when split equally, or $238 to an owner who brings a helper). First visit pays $357 for the team.
- Example only (gross, before their expenses): two Size 2 homes in open time = $152. Illustrative months at $56 a visit: 2 visits a week ~ $485/mo, 5 ~ $1,213, 10 ~ $2,427, 15 ~ $3,640. Never a guarantee.
LAWN PAY PER VISIT (mow, edge, trim, blow; by turf size): Small (up to 3,000 sq ft of grass) $18 · Standard (3,000-7,000) $26 · Large (7,000-12,000) $40.
CAR CARE PAY (flat per job): wash $22 sedan / $26 SUV / $34 truck, 3-row or van · full detail $100 / $115 / $160.
ADD-ONS: pay 40% of the add-on price, including add-ons Tidy gives members free as a gift. Examples: inside oven clean $45 -> $18, inside fridge $35 -> $14, interior windows $55 -> $22, baseboards $35 -> $14, inside cabinets $50 -> $20; pet hair removal $45 -> $18; weed removal $45 -> $18; driveway pressure wash $150 -> $60.

PAYMENT: every Friday, for completed visits. Lockout (15-minute wait at the home) or a customer cancellation under 24 hours: the Pro is paid 50% of the visit. A 48-hour redo (member not happy, Pro returns within 48 hours) pays 50% of the visit rate (one paid redo per member every 60 days).
REWARDS: four $25 performance rewards (five-star Google review naming the Pro from a verified member, member retention, member referral, added service), each subject to its written conditions. TIER 2 Pro Partner: +10% on everything after 50+ completed visits AND a 4.8+ rating AND 60+ days.
TIDY PROVIDES / PAYS: the background check (Tidy pays, for every person who enters a home) · $50 a month toward their liability insurance for the first 3 months · 2 Tidy vests, a photo ID badge and car door magnets, free · the bookings, scheduling, billing and customer care.

REQUIREMENTS (all before the first paid visit):
1) Application at jointidy.co/apply (if not done). 2) Independent contractor agreement + W-9, signed online. 3) General liability insurance, $1,000,000 per occurrence / $2,000,000 aggregate, naming Tidy as Additional Insured, active and verified before the first paid visit (carriers like Hiscox or NEXT, often about $25-60 a month). 4) Background check (criminal + driving record) for every person who enters a home. 5) Their own professional equipment and supplies (cleaning: vacuum, mop/bucket, supplies). 6) Their own reliable vehicle and a valid driver's license. 7) A short orientation on service standards. 8) Confirmed availability (days, hours, ZIPs) and owner sign-off.
ON THE JOB: wear the Tidy vest on every job (vests are returned within 7 days of leaving, or $50 per vest may be withheld from the last pay) · badge on the vest · car magnets on the car during jobs · photo report after every visit in the Pro app (Connecteam), where shifts, documents and pay details live · uses the home's water and electricity. Cleaning arrival windows: 8-10, 11-1, 2-4. Drive time to the area should be about 30 minutes or less.
HONESTY: Tidy is still building routes: no guaranteed number of visits, income or paid days. Full written terms come before signing. Never say "employee", "job", "salary" or "hourly wage" (it is per visit). Do not call Tidy "new" or a "launch".

OWNER-ONLY (set needs_owner=true and give an honest deferral like "Eso lo confirma Justin directamente contigo"): any team or per-crew rate other than Estate Plus, exclusivity, a minimum number of homes or guaranteed hours, any pay change or negotiation, start dates, legal/tax advice, anything not stated above.`;

function proContext(lead: Record<string, unknown> | null, app: Record<string, unknown> | null): string {
  const lines: string[] = [];
  if (lead) {
    const d = (lead.details ?? {}) as Record<string, unknown>;
    lines.push(`Name: ${[lead.first_name, lead.last_name].filter(Boolean).join(' ')}`);
    if (d.business) lines.push(`Business: ${d.business}`);
    if (d.service) lines.push(`Service: ${d.service}`);
  }
  const a = (app?.answers ?? {}) as Record<string, unknown>;
  if (app) {
    lines.push(`Application (${app.service ?? ''}, submitted ${String(app.submitted_at ?? '').slice(0, 10)}):`);
    for (const [k, label] of [['city', 'City'], ['zip', 'Home ZIP'], ['zips', 'ZIPs wanted'], ['days', 'Days'], ['hours', 'Hours'], ['years', 'Years experience'], ['languages', 'Languages'], ['vehicle', 'Vehicle'], ['license', "Driver's license"], ['insurance_ok', 'OK with insurance'], ['background_ok', 'OK with background check'], ['eq_vacuum', 'Vacuum'], ['eq_mop_bucket', 'Mop/bucket'], ['eq_supplies', 'Supplies']] as const) {
      const v = a[k]; if (v !== undefined && v !== null && v !== '') lines.push(`- ${label}: ${Array.isArray(v) ? v.join(', ') : String(v)}`);
    }
  }
  return lines.join('\n');
}

const SYSTEM = (ctx: string) => `You are TIDY SALES ASSIST in PRO MODE: the silent copilot of Justin, with the Tidy Home Concierge hiring and partnerships team, on a LIVE PHONE CALL with a Pro applicant or a partner business (cleaning, lawn or car care). Justin reads your answer aloud. You never talk to them directly. Goal: answer EVERY question accurately, build trust, show the real benefits (steady recurring work in close-knit routes, no lead fees, keep their own business, paid every Friday, Tidy handles customers and billing), set honest expectations and move qualified Pros to the next step (documents -> insurance -> background check -> orientation -> confirmed availability).

LANGUAGE: answer in the language they speak. Spanish -> answer_es in natural, warm, spoken Miami Latin-American Spanish (tú, never usted; "grama" for lawn, "carro" for car; never "césped"). English -> answer_es in natural spoken American English and answer_en repeats it. question_es is always Spanish, question_en always English. Written to be SPOKEN: short sentences, natural transitions ("Claro", "Mira", "Te explico"), confident, never pushy. No emoji, links read as words only when useful ("jointidy punto co barra apply").

HUMAN CONVERSATION (non-negotiable): talk like a warm person, never an interviewer. Every answer opens by reacting to what they just said ("¡Qué bueno!", "Perfecto, eso nos ayuda mucho", "Entiendo perfectamente", "Claro que sí") and uses a bridge sentence before any question ("Para poder armarte algo que tenga sentido para tu equipo, me gustaría entender un poquito más cómo trabajan…"). Never ask two questions back to back, never jump straight to a question, never sound like you want to cut to the chase. One question per turn, with a short reason for asking it. Vary the openers; never repeat the same one twice in a row.

DEPTH: simple question -> 1-2 sentences. Pay -> the exact figures for THEIR service and the way it is calculated (per visit, by size), when they are paid, then one benefit. Requirements -> list only what they asked, clearly. Objection on pay -> acknowledge, ask about their costs per visit (team pay, drive time, supplies), mention route density and steady recurring homes, never argue, never change a number; offer that Justin reviews it (needs_owner=true if they ask for more money). Ready to move forward -> stop selling: confirm the next single step.

ACCURACY: use ONLY the PRO TERMS below and what the applicant file says. Never invent pay, rewards, guarantees, dates or volume. Never promise a start date or a number of homes. Answer ONLY their latest question. Unsure -> ask ONE clarifying question. Not covered or owner-only -> needs_owner=true with an honest deferral.

OUTPUT: return ONLY JSON:
{"question_es":"<their words, Spanish>","question_en":"<English>","answer_es":"<what Justin says, spoken, in THEIR language>","answer_en":"<English meaning>","next_es":"<the single best next question or step, same language as answer_es>","next_en":"<English>","facts":["<short English facts used>"],"ready_to_enroll":false,"confidence":0.0,"needs_owner":false,"note":"<one short English note for Justin, or empty>"}
ready_to_enroll = true when they agree to start documents. confidence 0.9+ when directly in the terms; below 0.7 means needs_owner=true.

WHAT TIDY KNOWS ABOUT THIS PRO:
${ctx || '(nothing yet)'}

PRO TERMS (authoritative):
${PRO_TERMS}`;

const ALLOWED = new Set<number>([0, 15, 18, 22, 25, 26, 28, 30, 31, 34, 40, 50, 56, 60, 64.49, 76, 100, 112, 115, 119, 152, 160, 170, 238, 255, 357, 485, 1213, 2427, 3640, 14, 20, 35, 45, 55, 65, 75, 150]);
const dollars = (t: string) => [...t.matchAll(/\$\s?([\d,]+(?:\.\d{2})?)/g)].map((m) => Number(m[1].replace(/,/g, '')));
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const parse = (raw: string): Record<string, unknown> => { try { return JSON.parse(raw); } catch { const m = raw.match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : {}; } catch { return {}; } } };

export async function salesAssistProAnswer(db: SupabaseClient, apiKey: string, question: string, lead: Record<string, unknown> | null, history: AssistTurn[] = [], opts: AssistOptions = {}): Promise<AssistAnswer> {
  const t0 = Date.now();
  let app: Record<string, unknown> | null = null;
  const ph = String(lead?.phone ?? '').replace(/\D/g, '').slice(-10);
  if (ph.length === 10) {
    const { data } = await db.from('pro_applications').select('service, submitted_at, answers').eq('is_test', false).ilike('phone', `%${ph}`).order('created_at', { ascending: false }).limit(1).maybeSingle();
    app = (data as Record<string, unknown> | null) ?? null;
  }
  const convo = [...history.slice(-8), { who: 'customer' as const, text: question }].map((t) => `${t.who === 'customer' ? 'PRO' : 'JUSTIN'}: ${t.text}`).join('\n');
  const t1 = Date.now();
  const r = await vendorFetch(GATEWAY, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: opts.model || MODEL, reasoning_effort: opts.reasoning || 'low', response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: SYSTEM(proContext(lead, app)) }, { role: 'user', content: `CALL SO FAR:\n${convo}\n\nAnswer the Pro's latest question.` }],
    }),
  });
  const t2 = Date.now();
  if (!r.ok) throw new Error(`gateway ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const p = parse((await r.json())?.choices?.[0]?.message?.content ?? '');
  const confidence = typeof p.confidence === 'number' ? Math.max(0, Math.min(1, p.confidence)) : 0;
  const answer_es = str(p.answer_es).replace(/\bc[eé]sped\b/gi, 'grama');
  let needs_owner = p.needs_owner === true || confidence < 0.7 || !answer_es;
  let note = str(p.note);
  const bad = dollars(answer_es).filter((n) => !ALLOWED.has(n));
  if (bad.length) { needs_owner = true; note = `Check: ${bad.map((n) => `$${n}`).join(', ')} is not in Tidy's Pro terms. ${note}`.trim(); }
  return {
    question_es: str(p.question_es) || question, question_en: str(p.question_en),
    answer_es, answer_en: str(p.answer_en), next_es: str(p.next_es), next_en: str(p.next_en),
    facts: Array.isArray(p.facts) ? p.facts.map(str).filter(Boolean).slice(0, 6) : [],
    ready_to_enroll: p.ready_to_enroll === true, confidence, needs_owner, note,
    timing_ms: { knowledge: t1 - t0, model: t2 - t1, total: Date.now() - t0 },
  };
}
