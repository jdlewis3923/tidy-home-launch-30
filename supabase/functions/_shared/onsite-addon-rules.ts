export function onsiteAddonAssignment(assigned: number | null, team: number[] | null, pro: number | null): boolean {
  return pro !== null && (assigned === pro || (team ?? []).includes(pro));
}
export function onsiteAddonWindow(start: string | null, end: string | null, now = Date.now()): boolean {
  return !!start && !!end && now >= Date.parse(start) - 30 * 60000 && now <= Date.parse(end) + 30 * 60000;
}