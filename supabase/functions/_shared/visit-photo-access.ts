// Permanent internal retention; customer access is bounded by visit completion.
export const MEMBER_PHOTO_DAYS = 30;
export function memberPhotoSeconds(completedAt: string | null | undefined, now = Date.now(), cap = 900): number {
  if (!completedAt) return 0;
  const completed = Date.parse(completedAt);
  if (!Number.isFinite(completed) || completed > now) return 0;
  return Math.max(0, Math.min(cap, Math.floor((completed + MEMBER_PHOTO_DAYS * 86400000 - now) / 1000)));
}