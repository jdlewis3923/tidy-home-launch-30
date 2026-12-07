// GSM-7 helpers for customer texts. A single non-GSM character (— ’ “ … ·) switches the whole
// message to UCS-2 and 70-character segments, so punctuation is swapped for GSM equivalents.
// Spanish keeps é ñ ü ¿ ¡ (inside GSM-7); á í ó ú are outside it and are sent without the accent.
const GSM = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXT = '^{}\\[~]|€';
const SWAP: Record<string, string> = {
  '—': '-', '–': '-', '‑': '-', '−': '-', '‘': "'", '’': "'", '‚': "'", '“': '"', '”': '"', '„': '"', '…': '...', '·': '-', '•': '-', '→': '>', '←': '<',
  '\u00a0': ' ', '\u202f': ' ', '\u2009': ' ', '×': 'x', '✓': '', '✔': '', '★': '*', '®': '', '™': '', '²': '2', '½': '1/2', '«': '"', '»': '"',
};
const ACCENTS: Record<string, string> = { á: 'a', í: 'i', ó: 'o', ú: 'u', Á: 'A', Í: 'I', Ó: 'O', Ú: 'U' };

export const isGsmChar = (c: string) => GSM.includes(c) || GSM_EXT.includes(c);
export const isGsm = (text: string) => Array.from(text).every(isGsmChar);

/**
 * Make a text GSM-7: punctuation is swapped, á í ó ú lose their accent (they are the only common
 * Spanish letters outside GSM-7), and é ñ ü ¿ ¡ stay because GSM-7 carries them.
 * Anything else outside the alphabet falls back to its base letter or is dropped.
 */
export function toGsm(text: string): string {
  let out = '';
  for (const c of Array.from(text)) {
    if (isGsmChar(c)) out += c;
    else if (SWAP[c] !== undefined) out += SWAP[c];
    else if (ACCENTS[c]) out += ACCENTS[c];
    else {
      const base = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (base && base !== c && Array.from(base).every(isGsmChar)) out += base;
    }
  }
  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

/** Billed segments: 160/153 for GSM-7, 70/67 for UCS-2. */
export function smsSegments(text: string): { encoding: 'GSM-7' | 'UCS-2'; segments: number; length: number } {
  if (isGsm(text)) {
    const len = Array.from(text).reduce((n, c) => n + (GSM_EXT.includes(c) ? 2 : 1), 0);
    return { encoding: 'GSM-7', length: len, segments: len <= 160 ? 1 : Math.ceil(len / 153) };
  }
  const len = text.length;
  return { encoding: 'UCS-2', length: len, segments: len <= 70 ? 1 : Math.ceil(len / 67) };
}
