const COLORS = ['#ff8a00', '#58cc02', '#1cb0f6', '#ffc800', '#ff4b4b', '#ce82ff'];
const PARTICLES = Array.from({ length: 14 }, (_, i) => ({
  angle: (360 / 14) * i + (i % 2 ? 8 : -8),
  distance: 46 + (i % 3) * 14,
  color: COLORS[i % COLORS.length],
}));

/** A small confetti burst from the centre of its (relatively positioned) parent. */
export function Burst() {
  return (
    <span className="burst" aria-hidden>
      {PARTICLES.map((p, i) => (
        <i key={i} style={{ '--a': `${p.angle}deg`, '--d': `${p.distance}px`, background: p.color } as React.CSSProperties} />
      ))}
    </span>
  );
}
