import { memo, useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { STATES } from '@lid/shared/constants';
import { isRtl, useT } from '@lid/core/i18n';
import { useQuestionTranslation } from '@lid/core/queries';
import { questionNumber, type Question } from '@lid/core/questions';
import { useStore } from '@lid/core/store';
import { noteTranslation } from '@lid/core/trUsage';
import { font, radii, space } from '@lid/tokens/theme';
import { IMAGES } from '../../data/images';
import { useTheme } from '../../theme';

/*
 * Small question building blocks used by the live test (web: components/question/QuestionParts).
 * Kept local so the live screens don't depend on the question screen's port.
 */

export const QuestionImage = memo(function QuestionImage({ q }: { q: Question }) {
  const src = q.img ? IMAGES[q.img] : undefined;
  if (!src) return null;
  const { width, height } = Image.resolveAssetSource(src) ?? { width: 4, height: 3 };
  return (
    <View style={styles.imgWrap}>
      <Image source={src} style={[styles.img, { aspectRatio: width && height ? width / height : 4 / 3 }]} resizeMode="contain" />
    </View>
  );
});

export function QuestionBadge({ q }: { q: Question }) {
  const t = useTheme();
  const numbering = useStore((s) => s.settings.numbering);
  return (
    <View style={[styles.badge, { backgroundColor: t.surface2 }]}>
      <Text style={[styles.badgeText, { color: t.muted }]}>
        {q.st ? `${STATES[q.st]} · ${q.id.split('-')[1]}` : `#${questionNumber(q, numbering)}`}
        {!q.st && numbering === '2014' && <Text style={styles.badgeAlt}> · 2025: {q.id}</Text>}
      </Text>
    </View>
  );
}

/**
 * Interlinear translation: a small, muted line right under the German text it translates
 * (the question when `part` is "q", otherwise the answer with that index into `q.a`).
 */
export function TrLine({ q, part }: { q: Question; part: 'q' | number }) {
  const lang = useStore((s) => s.settings.trLang);
  const s = useT();
  const t = useTheme();
  const { data, isError: error } = useQuestionTranslation(lang, q.id);
  useEffect(() => {
    noteTranslation(q.id);
  }, [q.id]);
  const text = data ? (part === 'q' ? data.q : data.a[part]) : null;
  if (error && part !== 'q') return null;
  // Years, numbers and names translate to themselves; repeating them only adds noise.
  const norm = (x: string) => x.replace(/[\s.…]+/g, ' ').trim().toLowerCase();
  if (text && norm(text) === norm(part === 'q' ? q.q : q.a[part])) return null;
  return (
    <Text
      style={[
        part === 'q' ? styles.trQ : styles.tr,
        { color: t.muted, opacity: text ? 0.85 : 0.4 },
        isRtl(lang) && styles.rtl,
      ]}
    >
      {text ?? (error ? s.translationFailed : '…')}
    </Text>
  );
}

const styles = StyleSheet.create({
  imgWrap: { marginVertical: space.md, alignItems: 'center' },
  img: { width: '100%', maxHeight: 260, borderRadius: radii.md, backgroundColor: '#ffffff' },
  badge: { alignSelf: 'flex-start', paddingHorizontal: space.ml, paddingVertical: space.xs, borderRadius: radii.pill },
  badgeText: { fontSize: font.size.xs, fontWeight: font.weight.heavy },
  badgeAlt: { fontWeight: font.weight.bold },
  tr: { marginTop: 3, fontSize: font.size.base * 0.88, fontWeight: font.weight.medium, lineHeight: font.size.base * 0.88 * 1.35 },
  trQ: { marginTop: space.sm, fontSize: font.size.base, fontWeight: font.weight.medium, lineHeight: font.size.base * 1.35 },
  rtl: { writingDirection: 'rtl' },
});
