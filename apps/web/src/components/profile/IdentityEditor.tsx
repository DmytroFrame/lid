import { useState } from 'react';
import { AVATAR_COLORS, AVATAR_EMOJIS, NAME_MAX } from '@lid/shared/constants';
import { randomIdentity } from '@lid/core/account';
import { useT } from '@/i18n';
import { Avatar } from '@/components/profile/Avatar';

export type Identity = { name: string; emoji: string; color: number };

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;

/** The last emoji typed into the field, so pasting or typing over the old one just works. */
function lastEmoji(text: string): string | null {
  const graphemes = [...segmenter.segment(text)].map((g) => g.segment).filter((g) => EMOJI_RE.test(g));
  return graphemes.at(-1) ?? null;
}

export function IdentityEditor({ value, onChange }: { value: Identity; onChange: (v: Identity) => void }) {
  const t = useT();
  const [suggestion] = useState(() => randomIdentity().name);
  const custom = !AVATAR_EMOJIS.includes(value.emoji);
  return (
    <div className="identity">
      <div className="identity-preview">
        <Avatar emoji={value.emoji} color={value.color} size={96} />
      </div>
      <label className="field">
        <span className="field-label">{t.name}</span>
        <div className="row">
          <input
            className="input"
            value={value.name}
            maxLength={NAME_MAX}
            placeholder={`${t.namePlaceholder} · ${suggestion}`}
            autoComplete="nickname"
            onChange={(e) => onChange({ ...value, name: e.target.value })}
          />
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            title={t.randomName}
            onClick={() => onChange({ ...value, name: randomIdentity().name })}
          >
            🎲
          </button>
        </div>
      </label>
      <div className="field">
        <span className="field-label">{t.pickColor}</span>
        <div className="color-grid">
          {AVATAR_COLORS.map(([from, to], i) => (
            <button
              type="button"
              key={i}
              className={`swatch ${value.color === i ? 'selected' : ''}`}
              style={{ background: `linear-gradient(160deg, ${from}, ${to})` }}
              onClick={() => onChange({ ...value, color: i })}
              aria-label={`color ${i + 1}`}
            />
          ))}
        </div>
      </div>
      <div className="field">
        <span className="field-label">{t.pickEmoji}</span>
        <label className="emoji-input">
          <input
            className={`input ${custom ? 'selected' : ''}`}
            inputMode="text"
            placeholder={`${t.customEmoji} 😀`}
            value={custom ? value.emoji : ''}
            onChange={(e) => {
              const emoji = lastEmoji(e.target.value);
              if (emoji) onChange({ ...value, emoji });
            }}
          />
        </label>
        <div className="emoji-grid">
          {AVATAR_EMOJIS.map((e) => (
            <button
              type="button"
              key={e}
              className={`emoji-cell ${value.emoji === e ? 'selected' : ''}`}
              onClick={() => onChange({ ...value, emoji: e })}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
