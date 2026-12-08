import { memo, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { AVATAR_COLORS } from '@lid/shared/constants';
import { genderOf, splitArticle, type Gender } from '@lid/core/vocab';
import { buttonColors, font, genderColors, layout, radii, space, type Theme } from '@lid/tokens/theme';
import { haptic } from '../lib/haptics';
import { useDir } from '../screens/profile/dir';
import { useTabBarInset } from './TabBar';
import { useTheme } from '../theme';

/**
 * Shared building blocks for every screen. They mirror the web's .btn / .card / .chip styles
 * (apps/web/src/styles/global.css) using @lid/tokens, so both apps look like one product.
 */

export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  style,
  contentStyle,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  // Inside the tabs the content scrolls under the floating bar but can always be scrolled clear of it.
  const barInset = useTabBarInset();
  const pad = barInset ? { paddingBottom: space.screen + barInset } : null;
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: t.bg }, style]} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.content, pad, contentStyle]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, pad, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

type TxtVariant = 'body' | 'muted' | 'small' | 'h1' | 'h2' | 'h3' | 'label';

export function Txt({ variant = 'body', style, ...rest }: TextProps & { variant?: TxtVariant }) {
  const t = useTheme();
  return <Text {...rest} style={[txt(t)[variant], style]} />;
}

const txtCache = new WeakMap<Theme, ReturnType<typeof makeTxt>>();
const txt = (t: Theme) => {
  let s = txtCache.get(t);
  if (!s) txtCache.set(t, (s = makeTxt(t)));
  return s;
};
const makeTxt = (t: Theme) =>
  StyleSheet.create({
    body: { color: t.text, fontSize: font.size.base, lineHeight: font.size.base * font.lineHeight },
    muted: { color: t.muted, fontSize: font.size.base, lineHeight: font.size.base * font.lineHeight },
    small: { color: t.muted, fontSize: font.size.sm, lineHeight: font.size.sm * font.lineHeight },
    h1: { color: t.text, fontSize: font.size.h1, fontWeight: font.weight.heavy },
    h2: { color: t.text, fontSize: font.size.h2, fontWeight: font.weight.heavy },
    h3: { color: t.text, fontSize: font.size.lg, fontWeight: font.weight.heavy },
    label: { color: t.muted, fontSize: font.size.xs, fontWeight: font.weight.heavy, textTransform: 'uppercase', letterSpacing: 0.6 },
  });

export type ButtonVariant = keyof typeof buttonColors | 'ghost';

/** Duolingo-style 3D button: a darker bottom border that the face presses into. */
export const Button = memo(function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  block = true,
  icon,
  style,
  textStyle,
  haptics = true,
  accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  block?: boolean;
  icon?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  haptics?: boolean;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const c =
    variant === 'ghost'
      ? { bg: t.surface, border: t.border, text: t.text }
      : disabled
        ? { bg: t.surface2, border: t.border, text: t.muted }
        : buttonColors[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        if (haptics) haptic('tap');
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.btn,
        block && styles.block,
        {
          backgroundColor: c.bg,
          borderColor: c.border,
          borderBottomWidth: pressed && !disabled ? layout.buttonBorder : layout.buttonBorderBottom,
          transform: [{ translateY: pressed && !disabled ? layout.buttonBorderBottom - layout.buttonBorder : 0 }],
        },
        style,
      ]}
    >
      <Text style={[styles.btnText, { color: c.text }, textStyle]} numberOfLines={2}>
        {icon ? `${icon} ` : ''}
        {title}
      </Text>
    </Pressable>
  );
});

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const t = useTheme();
  const base = [styles.card, { backgroundColor: t.surface, borderColor: t.border }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [base, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export function Chip({ label, on, onPress, dot }: { label: string; on?: boolean; onPress?: () => void; dot?: string }) {
  const t = useTheme();
  const dir = useDir();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={[styles.chip, dir.row, { borderColor: on ? t.blue : t.border, backgroundColor: on ? t.blue : t.surface }]}
    >
      {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
      <Text style={[styles.chipText, { color: on ? t.onAccent : t.text }]}>{label}</Text>
    </Pressable>
  );
}

/** Fills from the reading start: from the right in RTL UI languages. */
export function ProgressBar({ value, color, height = 14 }: { value: number; color?: string; height?: number }) {
  const t = useTheme();
  const dir = useDir();
  return (
    <View style={[styles.track, dir.row, { backgroundColor: t.border, height, borderRadius: height / 2 }]}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height, borderRadius: height / 2, backgroundColor: color ?? t.green }} />
    </View>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const t = useTheme();
  const dir = useDir();
  return (
    <View style={[styles.segmented, dir.row, { backgroundColor: t.surface2, borderColor: t.border }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[styles.segment, on && { backgroundColor: t.surface, borderColor: t.border }]}>
            <Text style={[styles.segmentText, { color: on ? t.blue : t.muted }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Loader() {
  const t = useTheme();
  return (
    <View style={styles.loader}>
      <ActivityIndicator color={t.brand} size="large" />
    </View>
  );
}

/** Emoji on the profile's gradient (AVATAR_COLORS), like the web avatar. */
export const Avatar = memo(function Avatar({ emoji, color, size = 40 }: { emoji: string; color: number; size?: number }) {
  const [from, to] = AVATAR_COLORS[color] ?? AVATAR_COLORS[0];
  const id = `av${color}`;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0.35" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
      <Text style={{ fontSize: size * 0.56 }}>{emoji}</Text>
    </View>
  );
});

/** German word coloured by grammatical gender (der/die/das), like the web's GermanWord. */
export function GermanWord({ word, gender, style }: { word: string; gender?: Gender | null; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  const g = genderOf(word, gender);
  const { article, base } = splitArticle(word);
  return (
    <Text style={[{ color: g ? genderColors[g] : t.text, fontWeight: font.weight.bold }, style]}>
      {article && <Text style={{ fontWeight: font.weight.black }}>{article} </Text>}
      {base}
      {g === 'pl' && <Text style={{ fontSize: font.size.sm }}> (Pl.)</Text>}
    </Text>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flex: 1 },
  content: { padding: space.screen, gap: space.lg, maxWidth: layout.maxWidth, width: '100%', alignSelf: 'center' },
  btn: {
    minHeight: 50,
    paddingHorizontal: space.xl,
    paddingVertical: space.lg,
    borderRadius: radii.card,
    borderWidth: layout.buttonBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  block: { alignSelf: 'stretch' },
  btnText: { fontSize: font.size.base, fontWeight: font.weight.heavy, textTransform: 'uppercase', letterSpacing: 0.5, textAlign: 'center' },
  card: { borderWidth: 2, borderBottomWidth: 4, borderRadius: radii.card, padding: space.xl, gap: space.md },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 2, borderRadius: radii.pill, paddingHorizontal: space.lg, paddingVertical: space.sm },
  chipText: { fontSize: font.size.sm, fontWeight: font.weight.bold },
  dot: { width: 10, height: 10, borderRadius: 5 },
  track: { flex: 1, overflow: 'hidden' },
  segmented: { flexDirection: 'row', borderWidth: 2, borderRadius: radii.md, padding: 3 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: space.md, borderRadius: radii.sm, borderWidth: 2, borderColor: 'transparent' },
  segmentText: { fontWeight: font.weight.heavy },
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxxl },
});
