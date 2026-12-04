export const PHOTO_SHARING_VERSION = '2026-12-04';
export const photoSharingWording = (language: string) => language === 'es'
  ? 'Permito que Tidy comparta fotos de antes y después de mis visitas en Google, sin rostros, números de casa, placas ni otros datos identificativos. Opcional; puedo retirar mi permiso en mi cuenta.'
  : 'I allow Tidy to share before-and-after visit photos on Google, without faces, house numbers, plates or other identifying details. Optional; I can withdraw permission in my account.';
export function photoSharingAllowed(profileConsent: boolean | null, latest: { granted: boolean; version: string } | null): boolean {
  return profileConsent === true && latest?.granted === true && latest.version === PHOTO_SHARING_VERSION;
}