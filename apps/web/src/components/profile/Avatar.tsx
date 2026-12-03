import { AVATAR_COLORS } from '@lid/shared/constants';

export function Avatar({ emoji, color, size = 40 }: { emoji: string; color: number; size?: number }) {
  const [from, to] = AVATAR_COLORS[color] ?? AVATAR_COLORS[0];
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.56,
        background: `linear-gradient(160deg, ${from}, ${to})`,
      }}
      aria-hidden
    >
      {emoji}
    </span>
  );
}
