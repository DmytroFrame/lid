import { memo, useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AVATAR_COLORS, AVATAR_EMOJIS, NAME_MAX } from '@lid/shared/constants';
import { randomIdentity } from '@lid/core/account';
import { useT } from '@lid/core/i18n';
import { font, radii, space, type Theme } from '@lid/tokens/theme';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme';
import { Avatar, Txt } from '../../ui';
import { useDir } from '../profile/dir';

export type Identity = { name: string; emoji: string; color: number };

/** Emoji detection; Hermes understands Unicode property escapes, the fallback covers the main emoji blocks. */
const EMOJI_RE = (() => {
  try {
    return new RegExp('\\p{Extended_Pictographic}|\\p{Regional_Indicator}', 'u');
  } catch {
    return /[←-⯿〰〽㊗㊙]|\ud83c[\udc00-\udfff]|\ud83d[\udc00-\udfff]|\ud83e[\udc00-\udfff]/;
  }
})();

const isJoiner = (cp: number) =>
  cp === 0x200d || // zero-width joiner
  cp === 0xfe0f ||
  cp === 0xfe0e || // variation selectors
  cp === 0x20e3 || // keycap
  (cp >= 0x1f3fb && cp <= 0x1f3ff) || // skin tones
  (cp >= 0xe0020 && cp <= 0xe007f); // tag sequences (flags of regions)
const isRegional = (cp: number) => cp >= 0x1f1e6 && cp <= 0x1f1ff;

/** User-perceived characters. Hermes has no Intl.Segmenter, so emoji sequences are joined by hand. */
function graphemes(text: string): string[] {
  const Segmenter = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Segmenter) return [...new Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((g) => g.segment);
  const out: string[] = [];
  let prev = 0;
  for (const ch of Array.from(text)) {
    const cp = ch.codePointAt(0)!;
    const last = out.length - 1;
    const pairFlag = isRegional(cp) && isRegional(prev) && Array.from(out[last] ?? '').length === 1;
    if (last >= 0 && (isJoiner(cp) || prev === 0x200d || pairFlag)) out[last] += ch;
    else out.push(ch);
    prev = cp;
  }
  return out;
}

/** The last emoji typed into the field, so pasting or typing over the old one just works. */
function lastEmoji(text: string): string | null {
  return (
    graphemes(text)
      .filter((g) => EMOJI_RE.test(g))
      .at(-1) ?? null
  );
}

export function IdentityEditor({ value, onChange }: { value: Identity; onChange: (v: Identity) => void }) {
  const t = useT();
  const th = useTheme();
  const dir = useDir();
  const [suggestion] = useState(() => randomIdentity().name);
  const custom = !AVATAR_EMOJIS.includes(value.emoji);
  const s = themed(th);
  // Stable pick handlers keep the memoized grid cells from re-rendering on every keystroke.
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  const pickColor = useCallback((color: number) => latest.current.onChange({ ...latest.current.value, color }), []);
  const pickEmoji = useCallback((emoji: string) => latest.current.onChange({ ...latest.current.value, emoji }), []);
  return (
    <View style={styles.identity}>
      <View style={styles.preview}>
        <Avatar emoji={value.emoji} color={value.color} size={96} />
      </View>

      <View style={styles.field}>
        <Txt variant="label" style={dir.text}>
          {t.name}
        </Txt>
        <View style={[styles.row, dir.row]}>
          <TextInput
            style={[s.input, styles.flex, dir.text]}
            value={value.name}
            maxLength={NAME_MAX}
            placeholder={`${t.namePlaceholder} · ${suggestion}`}
            placeholderTextColor={th.muted}
            autoComplete="nickname"
            textContentType="nickname"
            autoCorrect={false}
            returnKeyType="done"
            accessibilityLabel={t.name}
            onChangeText={(name) => onChange({ ...value, name })}
          />
          <Pressable
            onPress={() => {
              haptic('tap');
              onChange({ ...value, name: randomIdentity().name });
            }}
            accessibilityRole="button"
            accessibilityLabel={t.randomName}
            style={({ pressed }) => [s.dice, pressed && styles.pressedDown]}
          >
            <Text style={styles.diceText}>🎲</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.field}>
        <Txt variant="label" style={dir.text}>
          {t.pickColor}
        </Txt>
        <View style={[styles.grid, dir.row]}>
          {AVATAR_COLORS.map((_, i) => (
            <Swatch key={i} index={i} on={value.color === i} th={th} onPick={pickColor} />
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <Txt variant="label" style={dir.text}>
          {t.pickEmoji}
        </Txt>
        <TextInput
          style={[s.input, custom && s.inputOn, dir.text]}
          placeholder={`${t.customEmoji} 😀`}
          placeholderTextColor={th.muted}
          value={custom ? value.emoji : ''}
          autoCorrect={false}
          accessibilityLabel={t.customEmoji}
          onChangeText={(text) => {
            const emoji = lastEmoji(text);
            if (emoji) onChange({ ...value, emoji });
          }}
        />
        <View style={[styles.grid, dir.row]}>
          {AVATAR_EMOJIS.map((e) => (
            <EmojiCell key={e} emoji={e} on={value.emoji === e} th={th} onPick={pickEmoji} />
          ))}
        </View>
      </View>
    </View>
  );
}

const Swatch = memo(function Swatch({
  index,
  on,
  th,
  onPick,
}: {
  index: number;
  on: boolean;
  th: Theme;
  onPick: (i: number) => void;
}) {
  return (
    <Pressable
      onPress={() => {
        haptic('tap');
        onPick(index);
      }}
      accessibilityRole="button"
      accessibilityLabel={`color ${index + 1}`}
      accessibilityState={{ selected: on }}
      style={[styles.cell, styles.swatch, { borderColor: on ? th.blue : 'transparent' }]}
    >
      <Avatar emoji="" color={index} size={34} />
    </Pressable>
  );
});

const EmojiCell = memo(function EmojiCell({
  emoji,
  on,
  th,
  onPick,
}: {
  emoji: string;
  on: boolean;
  th: Theme;
  onPick: (e: string) => void;
}) {
  return (
    <Pressable
      onPress={() => {
        haptic('tap');
        onPick(emoji);
      }}
      accessibilityRole="button"
      accessibilityLabel={emoji}
      accessibilityState={{ selected: on }}
      style={[
        styles.cell,
        styles.emojiCell,
        { backgroundColor: on ? th.blue + '26' : th.surface2, borderColor: on ? th.blue : 'transparent' },
      ]}
    >
      <Text style={styles.emoji}>{emoji}</Text>
    </Pressable>
  );
});

const themedCache = new WeakMap<Theme, ReturnType<typeof makeThemed>>();
const themed = (t: Theme) => {
  let s = themedCache.get(t);
  if (!s) themedCache.set(t, (s = makeThemed(t)));
  return s;
};
const makeThemed = (t: Theme) =>
  StyleSheet.create({
    input: {
      borderWidth: 2,
      borderColor: t.border,
      backgroundColor: t.surface2,
      color: t.text,
      borderRadius: radii.md,
      paddingHorizontal: space.lg,
      paddingVertical: space.lg,
      fontSize: font.size.base,
      minHeight: 50,
    },
    inputOn: { borderColor: t.blue, fontSize: font.size.xxl },
    dice: {
      width: 50,
      height: 50,
      borderRadius: radii.md,
      borderWidth: 2,
      borderBottomWidth: 4,
      borderColor: t.border,
      backgroundColor: t.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });

const styles = StyleSheet.create({
  identity: { gap: space.xl },
  preview: { alignItems: 'center', paddingVertical: space.md },
  field: { gap: space.md },
  row: { alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  pressedDown: { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
  diceText: { fontSize: 22 },
  // Six columns like the web grids: 6 × 15% + 5 gaps of 2%.
  grid: { flexWrap: 'wrap', columnGap: '2%', rowGap: space.sm },
  cell: { width: '15%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  swatch: { borderRadius: radii.pill, borderWidth: 3 },
  emojiCell: { borderRadius: radii.lg, borderWidth: 2 },
  emoji: { fontSize: 27 },
});
