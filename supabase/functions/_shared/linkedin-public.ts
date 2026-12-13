// Finds our own posts on the public Tidy LinkedIn page (pure) — tested in src/test/linkedin-public.test.ts.
// Used by social-launch-publisher when LinkedIn accepted a post but no confirmation came back: a post is confirmed only when
// the page shows the same opening words, published within 20 minutes of the time we sent it.
export const LINKEDIN_PAGE = 'https://www.linkedin.com/company/jointidy/';
export type Sent = { post_id: string; caption: string; sent_at: string };
export type Found = { post_id: string; urn: string; url: string };
const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
const POST_URL = /^https:\/\/www\.linkedin\.com\/posts\/[A-Za-z0-9_%-]+-activity-(\d+)-[A-Za-z0-9_-]+$/;

export function publicLinkedinPosts(html: string): { text: string; at: number; url: string; urn: string }[] {
  const out: { text: string; at: number; url: string; urn: string }[] = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    let j: unknown; try { j = JSON.parse(m[1]); } catch { continue; }
    const items = Array.isArray(j) ? j : (j as { '@graph'?: unknown[] })?.['@graph'] ?? [j];
    for (const it of items as Record<string, unknown>[]) {
      const url = typeof it?.mainEntityOfPage === 'string' ? it.mainEntityOfPage : ''; const id = POST_URL.exec(url)?.[1];
      const at = Date.parse(String(it?.datePublished ?? ''));
      if (it?.['@type'] !== 'SocialMediaPosting' || !id || !Number.isFinite(at) || typeof it.text !== 'string') continue;
      out.push({ text: it.text, at, url, urn: `urn:li:activity:${id}` });
    }
  }
  return out;
}
/** Each sent post matched to at most one public post, and each public post used once. */
export function matchLinkedinPublic(html: string, sent: Sent[]): Found[] {
  const seen = publicLinkedinPosts(html); const used = new Set<string>(); const found: Found[] = [];
  for (const s of sent) {
    const head = norm(s.caption).slice(0, 90); const t = Date.parse(s.sent_at);
    if (head.length < 40 || !Number.isFinite(t)) continue;
    const hit = seen.find(p => !used.has(p.urn) && Math.abs(p.at - t) <= 20 * 60_000 && norm(p.text).startsWith(head));
    if (hit) { used.add(hit.urn); found.push({ post_id: s.post_id, urn: hit.urn, url: hit.url }); }
  }
  return found;
}
