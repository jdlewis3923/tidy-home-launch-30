/** Member dashboard shared pieces: the Tidy four-point sparkle (uses the site's star spin via .mc-star) and icons. */
export function Sparkle({ className = '', size = 24, title }: { className?: string; size?: number; title?: string }) {
  return (
    <svg className={`md-sparkle ${className}`} width={size} height={size} viewBox="0 0 24 24" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <path d="M12 0c.9 6.6 4.5 10.2 12 12-7.5 1.8-11.1 5.4-12 12-.9-6.6-4.5-10.2-12-12C7.5 10.2 11.1 6.6 12 0Z" fill="currentColor" />
    </svg>
  );
}

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
export const Icon = {
  arrowR: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  arrowL: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>,
  plus: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>,
  check: () => <svg viewBox="0 0 24 24" {...P} strokeWidth={2.6} aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  camera: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13.5" r="3.5" /></svg>,
  home: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1Z" /></svg>,
  gift: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><rect x="3.5" y="8" width="17" height="4" rx="1" /><path d="M5 12v8h14v-8M12 8v12M12 8c-1.5-3-5-4-5-1.5S10 8 12 8Zm0 0c1.5-3 5-4 5-1.5S14 8 12 8Z" /></svg>,
  chat: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7l-4.2 1.3 1.3-4A8 8 0 1 1 20 11.5Z" /></svg>,
  card: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h4" /></svg>,
  globe: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3Z" /></svg>,
  bell: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>,
  grid: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" /></svg>,
  calendar: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>,
  user: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c1.2-4 4-6 7.5-6s6.3 2 7.5 6" /></svg>,
  x: () => <svg viewBox="0 0 24 24" {...P} aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>,
};
