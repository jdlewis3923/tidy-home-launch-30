import { describe, expect, it } from 'vitest';
import { GOOGLE_BUSINESS_LOCATION, GOOGLE_REVIEW_URL, googleMediaDryRun } from '../../supabase/functions/_shared/google-photo-dry-run';

describe('Google photo dry run', () => {
  it('targets only the verified Tidy location and real review URL', () => {
    const request = googleMediaDryRun('after', 'https://example.com/private-photo', true);
    expect(request.path).toBe('/my_business/v4/accounts/110810086287633891216/locations/16355841415349531484/media');
    expect(GOOGLE_BUSINESS_LOCATION).toBe('16355841415349531484');
    expect(GOOGLE_REVIEW_URL).toBe('https://search.google.com/local/writereview?placeid=ChIJnbnfZCB-_kgR3v4jPoehurM');
  });
  it('allowlists payload fields and excludes member or visit metadata', () => {
    const request = googleMediaDryRun('before', 'https://example.com/private-photo', true);
    expect(Object.keys(request.body)).toEqual(['mediaFormat', 'sourceUrl', 'locationAssociation', 'description']);
    expect(request.body).not.toHaveProperty('user_id');
    expect(request.body).not.toHaveProperty('address');
    expect(request.body.description).toBe('Before the visit');
  });
  it('requires an explicit admin privacy review', () => {
    expect(() => googleMediaDryRun('after', 'https://example.com/private-photo', false)).toThrow('privacy_review_required');
  });
  it('rejects public insecure photo sources', () => {
    expect(() => googleMediaDryRun('after', 'http://example.com/photo', true)).toThrow('private_https_photo_required');
  });
});
