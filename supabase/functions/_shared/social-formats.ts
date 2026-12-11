// Request shapes for the multi-part social formats (pure) — tested in src/test/social-formats.test.ts; sent only by social-launch-publisher.
export type Slide = { url: string; alt?: string };
export type Poll = { question: string; options: string[]; days: number };
export const LINKEDIN_VERSION = '202610';
const ASSET = /^https:\/\/jointidy\.co\/__l5e\/assets-v1\/[a-f0-9-]+\/[a-zA-Z0-9._-]+\.jpe?g$/;
export const STORED_PDF = /^https:\/\/jointidy\.co\/__l5e\/assets-v1\/[a-f0-9-]+\/[a-zA-Z0-9._-]+\.pdf$/;

/** Ordered slide links of a carousel; throws unless there are 2–10 stored JPEGs (Instagram's limits). */
export function carouselSlideUrls(slides: unknown): string[] {
  const urls = (Array.isArray(slides) ? slides : []).map(s => (s as Slide)?.url);
  if (urls.length < 2 || urls.length > 10) throw new Error('A carousel needs 2 to 10 slides');
  if (urls.some(u => typeof u !== 'string' || !ASSET.test(u))) throw new Error('Every carousel slide must be a stored JPEG');
  if (new Set(urls).size !== urls.length) throw new Error('A carousel cannot repeat a slide');
  return urls;
}
/** One 64-character fingerprint for an ordered set of slides, so the 90-day repeat rule covers a carousel. */
export async function combinedHash(hashes: string[]): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(hashes.join('|')));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export const igCarouselChild = (url: string): Record<string, string> => ({ image_url: url, is_carousel_item: 'true' });
export const igCarouselParent = (children: string[], caption: string): Record<string, string> => ({ media_type: 'CAROUSEL', children: children.join(','), caption });
/** A Facebook photo that is uploaded but not shown; `temporary` ones expire by themselves (used by the check that publishes nothing). */
export const fbUnpublishedPhoto = (url: string, temporary = false): Record<string, string> => ({ url, published: 'false', ...(temporary ? { temporary: 'true' } : {}) });
export function fbMultiPhotoPost(photoIds: string[], message: string, published = true): Record<string, string> {
  const body: Record<string, string> = { message, ...(published ? {} : { published: 'false' }) };
  photoIds.forEach((id, i) => { body[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
  return body;
}

/** The poll written as a plain text post: the approved caption, then the options, nothing else added. */
export function pollAsText(caption: string, poll: Poll): string {
  const head = caption.includes(poll.question) ? caption.trim() : `${caption.trim()}\n\n${poll.question}`;
  return `${head}\n\n${poll.options.map(o => `- ${o}`).join('\n')}`;
}
/** LinkedIn reads these characters as markup in post text; a backslash keeps them literal. Hashtags stay as typed. */
export const linkedinText = (s: string) => s.replace(/[\\|{}@[\]()<>*_~]/g, c => `\\${c}`);
const DURATION: Record<number, string> = { 1: 'ONE_DAY', 3: 'THREE_DAYS', 7: 'SEVEN_DAYS', 14: 'FOURTEEN_DAYS' };
const shell = (author: string, commentary: string) => ({
  author, commentary: linkedinText(commentary), visibility: 'PUBLIC', lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false,
  distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
});
export function linkedinPollPost(author: string, commentary: string, poll: Poll) {
  if (poll.options.length < 2 || poll.options.length > 4 || poll.options.some(o => !o.trim() || o.length > 30)) throw new Error('A poll needs 2 to 4 options of at most 30 characters');
  if (!poll.question.trim() || poll.question.length > 140) throw new Error('A poll question is 1 to 140 characters');
  if (!DURATION[poll.days]) throw new Error('A poll runs 1, 3, 7 or 14 days');
  return { ...shell(author, commentary), content: { poll: { question: poll.question, options: poll.options.map(text => ({ text })), settings: { duration: DURATION[poll.days] } } } };
}
export function linkedinDocumentPost(author: string, commentary: string, documentUrn: string, title: string) {
  if (!/^urn:li:document:[A-Za-z0-9_-]+$/.test(documentUrn)) throw new Error('LinkedIn document reference missing');
  return { ...shell(author, commentary), content: { media: { title: title.slice(0, 100), id: documentUrn } } };
}
/** The document's public title: the headline printed on its cover slide. */
export function linkedinDocumentTitle(slides: unknown): string {
  const alt = (Array.isArray(slides) ? (slides[0] as Slide)?.alt : '') ?? '';
  const words = alt.includes('words:') ? alt.slice(alt.indexOf('words:') + 6).trim().replace(/\.+$/, '') : '';
  return words.split(/\.\s+/).pop()?.trim() || 'Tidy Home Concierge';
}
/** LinkedIn hands back a full upload link; the same path is sent through the connection. Anything else is refused. */
export function linkedinGatewayPath(uploadUrl: string): string {
  const u = new URL(uploadUrl);
  if (u.protocol !== 'https:' || !['api.linkedin.com', 'www.linkedin.com'].includes(u.hostname)) throw new Error('Unexpected LinkedIn upload address');
  return `${u.pathname.replace(/^\//, '')}${u.search}`;
}
