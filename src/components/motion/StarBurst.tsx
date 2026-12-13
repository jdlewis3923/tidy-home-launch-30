/** A single, decorative confetti burst in brand colours: mount only on confirmed reservation/payment success. */
const COLORS = ['var(--confetti-navy)', 'var(--confetti-blue)', 'var(--confetti-yellow)'];
const PIECES = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * Math.PI * 2 + (i % 3) * 0.21;
  const reach = 70 + (i * 37) % 60;
  return {
    x: Math.cos(angle) * reach,
    y: Math.sin(angle) * reach * 0.7 - 40,
    r: (i * 47) % 360,
    delay: (i % 5) * 18,
    color: COLORS[i % 3],
    round: i % 4 === 0,
  };
});

export default function StarBurst() {
  return (
    <div className="tidy-star-burst" aria-hidden="true">
      {PIECES.map((p, i) => (
        <span
          key={i}
          className={p.round ? 'is-round' : undefined}
          style={{ '--star-x': `${p.x.toFixed(1)}px`, '--star-y': `${p.y.toFixed(1)}px`, '--star-r': `${p.r}deg`, '--star-delay': `${p.delay}ms`, '--star-color': p.color } as React.CSSProperties}
        />
      ))}
    </div>
  );
}
