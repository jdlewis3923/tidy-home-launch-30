/** A single, decorative burst: mount only on confirmed reservation/payment success. */
export default function StarBurst() {
  return <div className="tidy-star-burst" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <span key={index} style={{ '--star-x': `${Math.cos(index * Math.PI / 4) * 70}px`, '--star-y': `${Math.sin(index * Math.PI / 4) * 55 - 20}px` } as React.CSSProperties}>✦</span>)}</div>;
}