/**
 * "Tidy Pro" naming for stored member emails (owner rule, Dec 12 2026): the first mention in a message is
 * "Tidy Pro" ("Pro de Tidy"), later ones "your Pro" ("tu Pro"); "vetted", "crew" and "professional" are retired.
 * Wording only: tags, merge fields, styles and everything outside the body are left byte-for-byte.
 */
const EN_FIRST = /\b(your|Your|a|A|the|The|same|Same|every|Every) Pro\b(?! Partner)/;
const ES_FIRST = /\b(tu|Tu|un|Un|el|El|al|mismo|Mismo|cada|Cada) Pro\b(?! de Tidy)/;

export function memberNaming(html: string): string {
  const es = /<html\b[^>]*lang=["']es["']/i.test(html);
  let inBody = false, skip = false, named = false;
  const words = (text: string) => text
    .replace(/background-checked and vetted/gi, 'background-checked')
    .replace(/same vetted person each time, in uniform/gi, 'a regular Tidy Pro, in uniform')
    .replace(/\b([Aa]) background-checked professional\b/g, '$1 background-checked Tidy Pro')
    .replace(/\bSame [Cc]rew\b/g, 'Your regular Tidy Pro')
    .replace(/\b([Yy])our same pro\b/g, '$1our same Pro')
    .replace(/\b([Tt])u profesional\b/g, '$1u Pro')
    .replace(/\b([Cc])ada Tidy Pro\b/g, '$1ada Pro de Tidy');
  return html.replace(/(<[^>]+>)|([^<]+)/g, (m: string, tag: string | undefined, text: string | undefined) => {
    if (tag) {
      if (/^<body\b/i.test(tag)) inBody = true;
      if (/^<(style|script|title)\b/i.test(tag)) skip = true;
      if (/^<\/(style|script|title)\b/i.test(tag)) skip = false;
      return m;
    }
    if (!inBody || skip || !text) return m;
    let out = words(text);
    if (/Tidy Pros?\b|Pros? de Tidy\b/.test(out)) named = true;
    else if (!named) {
      const first = out.replace(es ? ES_FIRST : EN_FIRST, es ? '$1 Pro de Tidy' : '$1 Tidy Pro');
      if (first !== out) { out = first; named = true; }
    }
    return out;
  });
}
