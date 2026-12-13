/** Renders a translated label ending in "→" with the arrow in its own span so it can slide on hover. */
export default function ArrowText({ text }: { text: string }) {
  const m = text.match(/^(.*?)\s*→\s*$/s);
  if (!m) return <>{text}</>;
  return <>{m[1]} <span className="tidy-arrow" aria-hidden="true">→</span></>;
}
