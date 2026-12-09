/**
 * One "Full name" field: everything before the last space is the first name, the last word is the last name.
 * A single word is a first name with no last name. Mirrored by supabase/functions/_shared/full-name.ts (parity-tested).
 */
export function splitFullName(name: string): { first: string; last: string } {
  const clean = String(name ?? '').trim().replace(/\s+/g, ' ');
  const at = clean.lastIndexOf(' ');
  return at < 0 ? { first: clean, last: '' } : { first: clean.slice(0, at), last: clean.slice(at + 1) };
}
