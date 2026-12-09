export const LINKEDIN_CONFIRMATION_TIMEOUT_MS = 10 * 60 * 1000;
export function linkedinPayload(caption: string, postId: string, callbackUrl: string, imageUrl?: string) {
  return { caption, ...(imageUrl ? { image_url: imageUrl } : {}), callback_url: callbackUrl, post_id: postId };
}
export function linkedinReceiptValid(urn: string, url: string): boolean {
  try {
    const link = new URL(url);
    return /^urn:li:(share|ugcPost|activity):\d+$/.test(urn) && link.protocol === 'https:' && ['linkedin.com', 'www.linkedin.com'].includes(link.hostname) && /^\/(feed\/update\/urn:li:|posts\/)/.test(link.pathname);
  } catch { return false; }
}
export function linkedinNeedsConfirmation(createdAt: number, now: number, urn?: string | null) {
  return !urn && now - createdAt >= LINKEDIN_CONFIRMATION_TIMEOUT_MS;
}
/**
 * Reads a Zap receipt without rejecting it for shape alone: extra fields, a URN that only appears inside the link,
 * a missing link, or a status written differently no longer cost us the confirmation. Never guesses a URN.
 */
export function normalizeLinkedinReceipt(body: unknown): { ok: true; post_id: string; linkedin_urn: string; linkedin_url: string } | { ok: false; reason: string; fields: string[] } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const fields = Object.keys(b).sort();
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
  const post_id = str(b.post_id);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(post_id)) return { ok: false, reason: 'post_id missing or not a calendar id', fields };
  const status = str(b.status).toLowerCase();
  if (status && !['posted', 'success', 'published', 'ok'].includes(status)) return { ok: false, reason: `status "${status.slice(0, 40)}" is not a success`, fields };
  const hay = [b.linkedin_urn, b.linkedin_url, b.urn, b.id, b.url].map(str).map(v => { try { return decodeURIComponent(v); } catch { return v; } }).join(' ');
  const urn = hay.match(/urn:li:(share|ugcPost|activity):\d+/)?.[0];
  if (!urn) return { ok: false, reason: 'no LinkedIn post URN in the receipt', fields };
  const given = str(b.linkedin_url) || str(b.url);
  const linkedin_url = linkedinReceiptValid(urn, given) ? given : `https://www.linkedin.com/feed/update/${urn}`;
  return { ok: true, post_id, linkedin_urn: urn, linkedin_url };
}
