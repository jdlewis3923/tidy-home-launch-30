/** The TIDY® / HOME CONCIERGE wordmark in the brand face (Montserrat). Sizing lives in `.tidy-wordmark` (index.css): set `--wm` to scale it. */
export default function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`tidy-wordmark ${className}`} data-testid="tidy-wordmark" aria-label="Tidy Home Concierge" role="img">
      <span className="tidy-wordmark-name" aria-hidden="true">TIDY<sup>®</sup></span>
      <span className="tidy-wordmark-tag" aria-hidden="true">Home Concierge</span>
    </span>
  );
}
