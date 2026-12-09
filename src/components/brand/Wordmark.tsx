/** The TIDY® / HOME CONCIERGE wordmark in the brand face (Montserrat). Sizing lives in `.tidy-wordmark` (index.css): set `--wm` to scale it. */
export default function Wordmark({ className = "", tagOnly = false }: { className?: string; /** Beside the circle logo, which already says TIDY®: only the tagline shows. */ tagOnly?: boolean }) {
  return (
    <span className={`tidy-wordmark ${tagOnly ? "is-tag-only" : ""} ${className}`} data-testid="tidy-wordmark" aria-label="Tidy Home Concierge" role="img">
      {!tagOnly && <span className="tidy-wordmark-name" aria-hidden="true">TIDY<sup>®</sup></span>}
      <span className="tidy-wordmark-tag" aria-hidden="true">Home Concierge</span>
    </span>
  );
}
