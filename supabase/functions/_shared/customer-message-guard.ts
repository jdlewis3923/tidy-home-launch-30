// No provider calls. Shared last-mile checks for customer messages.
export const unfilledTokens = (s: string) => [...new Set(s.match(/\{\{?\s*[a-zA-Z_]\w*(?:\.\w+)*\s*\}\}?/g) ?? [])];
export const testAddress = (email: string | null | undefined) => /(?:^agent-test\+|^qa[-+]|^test[-+]|@(?:example\.(?:com|org|net)|invalid|test\.invalid)$)/i.test(email ?? '');
export function customerSmsWindow(now: Date): boolean {
  const p = new Intl.DateTimeFormat('en-US', { timeZone:'America/New_York', weekday:'short', hour:'numeric', hourCycle:'h23' }).formatToParts(now);
  const hour = Number(p.find(x=>x.type==='hour')?.value);
  return p.find(x=>x.type==='weekday')?.value !== 'Sun' && hour>=8 && hour<18;
}
export function lifecycleHold(input: { created: string; occurred?: string; globalSince?: string; liveSince?: string; test?: boolean; email?: string; zapBlocked?: boolean }): string | null {
  if(input.test || testAddress(input.email)) return 'test contact: no send';
  if(input.zapBlocked) return 'waiting on Zapier off';
  const cut = Math.max(Date.parse(input.globalSince ?? ''), Date.parse(input.liveSince ?? ''));
  if(!Number.isFinite(cut) || Date.parse(input.created)<cut || Date.parse(input.occurred ?? input.created)<cut) return 'no backlog: before go-live';
  return null;
}
