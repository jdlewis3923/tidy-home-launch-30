// Owner digest/urgent text rules. Mirrored test: src/test/owner-digest.test.ts.
export type DigestItem = { severity: string; title: string; is_test?: boolean | null };

const QA_RE = /(^|[\s:(·-])(QA|E2E|TEST|ZZ Sync)(?=$|[\s:)·,-])|qa-check|qa readback|connecteam readback|agent-test|\(test run\)|tidytestmail\.com|@example\.com/i;
/** True for QA/test/e2e/agent-test items, which never reach the owner. */
export const isQaOwnerItem = (title: string, isTest?: boolean | null) => isTest === true || QA_RE.test(title ?? '');

const SOCIAL_RE = /^(\d+) social posts? not confirmed live$/i;
const ORDER: Record<string, number> = { urgent: 0, high: 1, normal: 2, info: 3 };

/** Drops QA items, collapses every social-post line into one, sorts by severity. */
export function cleanDigest<T extends DigestItem>(items: T[]): T[] {
  const real = items.filter((i) => !isQaOwnerItem(i.title, i.is_test));
  const social = real.filter((i) => SOCIAL_RE.test(i.title));
  const rest = real.filter((i) => !SOCIAL_RE.test(i.title));
  if (social.length) {
    const n = Math.max(...social.map((i) => Number(i.title.match(SOCIAL_RE)![1])));
    const sev = social.reduce((a, i) => (ORDER[i.severity] ?? 9) < (ORDER[a] ?? 9) ? i.severity : a, social[0].severity);
    rest.push({ ...social[0], severity: sev, title: `Social: ${n} post${n === 1 ? '' : 's'} not confirmed live` });
  }
  return rest.sort((a, b) => (ORDER[a.severity] ?? 9) - (ORDER[b.severity] ?? 9));
}

/** One SMS segment (≤160 GSM chars). Full detail stays in the email digest. */
export function ownerDigestSms(edition: '9AM' | '9PM', items: DigestItem[]): string {
  const list = cleanDigest(items);
  const urgent = list.filter((i) => i.severity === 'urgent').length;
  const head = `Tidy ${edition}: ${urgent} urgent, ${list.length} open.`;
  const tail = ' Details in email.';
  if (!list.length) return `Tidy ${edition}: nothing open.`;
  const gsm = (s: string) => s.replace(/[—–]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E]/g, '');
  const room = 160 - head.length - tail.length - ' Top: .'.length;
  let top = gsm(list[0].title).trim();
  if (top.length > room) top = top.slice(0, room - 1).trimEnd() + '~';
  return `${head} Top: ${top}.${tail}`;
}
