/** Contact normalization shared by paid confirmation payloads and their tests. */
export function e164Phone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, '');
  const phone = trimmed.startsWith('+') ? `+${digits}`
    : digits.length === 10 ? `+1${digits}`
    : digits.length === 11 && digits.startsWith('1') ? `+${digits}` : '';
  return /^\+[1-9]\d{6,14}$/.test(phone) ? phone : null;
}

export function confirmationPhone(reservationPhone: unknown, profilePhone: unknown): string | null {
  return e164Phone(reservationPhone) ?? e164Phone(profilePhone);
}