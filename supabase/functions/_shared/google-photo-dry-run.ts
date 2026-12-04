export const GOOGLE_BUSINESS_ACCOUNT = '110810086287633891216';
export const GOOGLE_BUSINESS_LOCATION = '16355841415349531484';
export const GOOGLE_REVIEW_URL = 'https://search.google.com/local/writereview?placeid=ChIJnbnfZCB-_kgR3v4jPoehurM';

export type GooglePhotoKind = 'before' | 'after';
export type GoogleMediaDryRun = {
  method: 'POST';
  path: string;
  body: {
    mediaFormat: 'PHOTO';
    sourceUrl: string;
    locationAssociation: { category: 'ADDITIONAL' };
    description: string;
  };
};

/** Allowlisted fields only: no member name, address, visit ID or provider metadata. */
export function googleMediaDryRun(kind: GooglePhotoKind, sourceUrl: string, privacyReviewed: boolean): GoogleMediaDryRun {
  if (!privacyReviewed) throw new Error('privacy_review_required');
  const url = new URL(sourceUrl);
  if (url.protocol !== 'https:') throw new Error('private_https_photo_required');
  return {
    method: 'POST',
    path: `/my_business/v4/accounts/${GOOGLE_BUSINESS_ACCOUNT}/locations/${GOOGLE_BUSINESS_LOCATION}/media`,
    body: {
      mediaFormat: 'PHOTO',
      sourceUrl: url.toString(),
      locationAssociation: { category: 'ADDITIONAL' },
      description: kind === 'before' ? 'Before the visit' : 'After the visit',
    },
  };
}
