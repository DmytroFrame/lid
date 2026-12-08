import { memo, useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { STATES } from '@lid/shared/constants';
import { isRtl, useT } from '@lid/core/i18n';
import { useHint, useQuestionTranslation } from '@lid/core/queries';
import { questionNumber, type Question } from '@lid/core/questions';
import { useStore } from '@lid/core/store';
import { noteTranslation } from '@lid/core/trUsage';
import { font, radii, space } from '@lid/tokens/theme';
import { Chip } from '../../ui';
import { IMAGES } from '../../data/images';
import { useDir } from '../profile/dir';
import { alpha, themedStyles } from './themed';

const ratios = new Map<string, number>();
function ratioOf(img: string) {
  let r = ratios.get(img);
  if (r === undefined) {
    const src = Image.resolveAssetSource(IMAGES[img] as number);
    r = src?.width && src.height ? src.width / src.height : 4 / 3;
    ratios.set(img, r);
  }
  return r;
}

export const QuestionImage = memo(function QuestionImage({ q }: { q: Question }) {
  const s = useStyles();
  if (!q.img || !IMAGES[q.img]) return null;
  const ratio = ratioOf(q.img);
  return (
    <View style={s.imgBox}>
      <Image
        source={IMAGES[q.img]}
        style={[s.img, { aspectRatio: ratio }]}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
});

export const QuestionBadge = memo(function QuestionBadge({ q }: { q: Question }) {
  const s = useStyles();
  const numbering = useStore((st) => st.settings.numbering);
  const dir = useDir();
  return (
    <View style={[s.badge, dir.rtl && s.badgeRtl]}>
      <Text style={s.badgeText}>
        {q.st ? (
          `${STATES[q.st]} · ${q.id.split('-')[1]}`
        ) : (
          <>
            #{questionNumber(q, numbering)}
            {numbering === '2014' && <Text style={s.badgeAlt}> · 2025: {q.id}</Text>}
          </>
        )}
      </Text>
    </View>
  );
});

// Years, numbers and names translate to themselves; repeating them only adds noise.
const norm = (x: string) => x.replace(/[\s.…]+/g, ' ').trim().toLowerCase();

/**
 * Interlinear translation: a small, muted line placed right under the German text it translates
 * (the question when `part` is "q", otherwise the answer with that index into `q.a`).
 */
export const TrLine = memo(function TrLine({ q, part, large }: { q: Question; part: 'q' | number; large?: boolean }) {
  const lang = useStore((st) => st.settings.trLang);
  const t = useT();
  const s = useStyles();
  const { data, isError: error } = useQuestionTranslation(lang, q.id);
  useEffect(() => {
    noteTranslation(q.id);
  }, [q.id]);
  const text = data ? (part === 'q' ? data.q : data.a[part]) : null;
  if (error && part !== 'q') return null;
  if (text && norm(text) === norm(part === 'q' ? q.q : q.a[part])) return null;
  return (
    <Text style={[s.tr, large && s.trLarge, !text && s.pending, isRtl(lang) ? s.rtl : s.ltr]}>
      {text ?? (error ? t.translationFailed : '…')}
    </Text>
  );
});

/** The explanation of the correct answer in the user's translation language. */
export const Explanation = memo(function Explanation({ q }: { q: Question }) {
  const lang = useStore((st) => st.settings.trLang);
  const t = useT();
  const s = useStyles();
  const { data, isError: error } = useQuestionTranslation(lang, q.id);
  if (error) return <Text style={s.expl}>{t.translationFailed}</Text>;
  if (!data) return <Text style={s.expl}>{t.translating}</Text>;
  if (!data.x) return null;
  return <Text style={[s.expl, isRtl(lang) ? s.rtl : s.ltr]}>{data.x}</Text>;
});

/** AI memory aid, loaded on demand and cached on the server and on the device. */
export const MemoryHint = memo(function MemoryHint({ q }: { q: Question }) {
  const lang = useStore((st) => st.settings.trLang);
  const t = useT();
  const s = useStyles();
  const [asked, setAsked] = useState(false);
  const { data, isError } = useHint(lang, q.id, asked);
  if (!asked) return <Chip label={`💡 ${t.memoryHint}`} onPress={() => setAsked(true)} />;
  return (
    <View style={s.hint}>
      <Text style={[s.hintText, isRtl(lang) ? s.rtl : s.ltr]}>
        💡 {data ?? (isError ? t.translationFailed : t.translating)}
      </Text>
    </View>
  );
});

/** The gold "long-press a word" tip and similar notes (.hint). */
export function Tip({ children }: { children: string }) {
  const s = useStyles();
  const dir = useDir();
  return (
    <View style={s.tip}>
      <Text style={[s.tipText, dir.text]}>{children}</Text>
    </View>
  );
}

export const useStyles = themedStyles((t) => ({
  imgBox: { alignItems: 'center', marginVertical: space.md },
  img: { width: '100%', maxHeight: 260, borderRadius: radii.md, backgroundColor: '#fff' },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: t.surface2,
    paddingHorizontal: space.ml,
    paddingVertical: space.xs,
    borderRadius: radii.pill,
  },
  badgeRtl: { alignSelf: 'flex-end' },
  badgeText: { fontSize: font.size.xs, fontWeight: font.weight.heavy, color: t.muted },
  badgeAlt: { fontWeight: font.weight.semibold, opacity: 0.7 },
  tr: {
    marginTop: 3,
    fontSize: font.size.base * 0.88,
    fontWeight: font.weight.medium,
    lineHeight: font.size.base * 0.88 * 1.35,
    color: t.muted,
    opacity: 0.85,
  },
  trLarge: { fontSize: font.size.base, lineHeight: font.size.base * 1.35, marginTop: space.sm },
  pending: { opacity: 0.4 },
  ltr: { writingDirection: 'ltr' },
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
  expl: {
    marginVertical: space.md,
    fontSize: font.size.base * 0.92,
    lineHeight: font.size.base * 0.92 * 1.45,
    color: t.muted,
  },
  hint: {
    backgroundColor: alpha(t.gold, 0.22),
    borderRadius: radii.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.ml,
    width: '100%',
  },
  hintText: { color: t.text, fontSize: font.size.base * 0.95, lineHeight: font.size.base * 0.95 * 1.4 },
  tip: {
    backgroundColor: alpha(t.gold, 0.2),
    borderRadius: radii.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.ml,
  },
  tipText: { color: t.text, fontSize: font.size.base * 0.9 },
}));
