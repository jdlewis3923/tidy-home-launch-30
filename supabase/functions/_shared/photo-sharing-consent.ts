export const PHOTO_SHARING_VERSION = '2026-12-04';
export function photoSharingAllowed(profileConsent: boolean | null, latest: { granted: boolean; version: string } | null): boolean {
  return profileConsent === true && latest?.granted === true && latest.version === PHOTO_SHARING_VERSION;
}
// Every future Google photo write must call this server-side, then sanitize the image.
export async function hasPhotoSharingConsent(db: any, userId: string): Promise<boolean> {
  const [{ data: p, error: pe }, { data: c, error: ce }] = await Promise.all([
    db.from('profiles').select('photo_sharing_consent').eq('user_id', userId).maybeSingle(),
    db.from('user_consents').select('granted,version').eq('user_id', userId).eq('kind', 'photo_sharing').order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  return !pe && !ce && photoSharingAllowed(p?.photo_sharing_consent ?? null, c ?? null);
}