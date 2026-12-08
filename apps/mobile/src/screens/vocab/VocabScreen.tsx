import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { useNavigation } from '@react-navigation/native';
import { RTL_LANGS } from '@lid/shared/constants';
import { useT } from '@lid/core/i18n';
import { activeVocab, useStore } from '@lid/core/store';
import { GENDER_COLORS, genderOf, removeWord, splitArticle, type Gender, type VocabWord } from '@lid/core/vocab';
import { buttonColors, font, radii, space } from '@lid/tokens/theme';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme';
import { Button, Card, Chip, GermanWord } from '../../ui';

type Item = { w: VocabWord; shown: boolean };

/** Personal dictionary: every word saved from the long-press translation popover. */
export function VocabScreen() {
  const s = useT();
  const t = useTheme();
  const navigation = useNavigation();
  const vocab = useStore(activeVocab);
  const [showTr, setShowTr] = useState(true);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<Gender | 'all'>('all');
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());

  const words = useMemo(() => Object.values(vocab).filter((w) => !w.deleted).sort((a, b) => b.addedAt - a.addedAt), [vocab]);
  const items = useMemo<Item[]>(
    () =>
      words
        .filter(
          (w) =>
            (filter === 'all' || genderOf(w.word, w.gender) === filter) &&
            (!q || splitArticle(w.word).base.toLowerCase().includes(q) || w.translation.toLowerCase().includes(q)),
        )
        .map((w) => ({ w, shown: showTr || !!revealed[w.id] })),
    [words, filter, q, showTr, revealed],
  );
  const genders: [Gender, string][] = [
    ['m', `der · ${s.genderM}`],
    ['f', `die · ${s.genderF}`],
    ['n', `das · ${s.genderN}`],
    ['pl', `die · ${s.genderPl}`],
  ];

  const onReveal = useCallback((id: string) => setRevealed((r) => ({ ...r, [id]: !r[id] })), []);
  const renderItem = useCallback(
    ({ item }: { item: Item }) => <VocabRow w={item.w} shown={item.shown} onReveal={onReveal} removeLabel={s.remove} />,
    [onReveal, s.remove],
  );

  const title = (
    <Text style={[styles.title, { color: t.text }]}>
      📖 {s.vocab}{' '}
      <Text style={[styles.small, { color: t.muted }]}>
        · {words.length} {s.wordsCount}
      </Text>
    </Text>
  );

  if (words.length === 0) {
    return (
      <SafeAreaView style={[styles.fill, { backgroundColor: t.bg }]} edges={['top']}>
        <View style={styles.emptyWrap}>
          {title}
          <Card>
            <Text style={[styles.body, { color: t.muted }]}>{s.vocabEmpty}</Text>
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: t.bg }]} edges={['top']}>
      <FlashList
        data={items}
        keyExtractor={(i) => i.w.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.head}>
            {title}
            <BigAction icon="🃏" title={s.vocabCards} subtitle={s.flashcardsHint} onPress={() => navigation.navigate('VocabCards')} />
            <View style={styles.searchRow}>
              <TextInput
                style={[styles.input, { borderColor: t.border, backgroundColor: t.surface2, color: t.text }]}
                placeholder={s.searchWords}
                placeholderTextColor={t.muted}
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
                autoCapitalize="none"
                clearButtonMode="while-editing"
                returnKeyType="search"
              />
              <Button
                title={showTr ? '🙈' : '👁️'}
                accessibilityLabel={showTr ? s.hideTranslation : s.showTranslation}
                variant={showTr ? 'ghost' : 'primary'}
                block={false}
                style={styles.iconBtn}
                onPress={() => {
                  setShowTr((v) => !v);
                  setRevealed({});
                }}
              />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip label={s.all} on={filter === 'all'} onPress={() => setFilter('all')} />
              {genders.map(([g, label]) => (
                <Chip key={g} label={label} dot={GENDER_COLORS[g]} on={filter === g} onPress={() => setFilter(g)} />
              ))}
            </ScrollView>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const VocabRow = memo(function VocabRow({
  w,
  shown,
  onReveal,
  removeLabel,
}: {
  w: VocabWord;
  shown: boolean;
  onReveal: (id: string) => void;
  removeLabel: string;
}) {
  const t = useTheme();
  const g = genderOf(w.word, w.gender);
  return (
    <View style={[styles.row, { borderColor: t.border, backgroundColor: t.surface }, g && { borderStartColor: GENDER_COLORS[g] }]}>
      <Pressable style={styles.rowMain} onPress={() => onReveal(w.id)} accessibilityRole="button">
        <GermanWord word={w.word} gender={w.gender} style={styles.de} />
        <Text
          style={[
            styles.tr,
            shown ? { color: t.text } : [styles.trHidden, { color: t.muted }],
            shown && RTL_LANGS.includes(w.lang) && styles.rtl,
          ]}
        >
          {shown ? w.translation : '•••'}
        </Text>
      </Pressable>
      <Pressable
        style={styles.remove}
        onPress={() => {
          haptic('tap');
          removeWord(w.id);
        }}
        accessibilityRole="button"
        accessibilityLabel={removeLabel}
        hitSlop={4}
      >
        <Text style={[styles.removeText, { color: t.muted }]}>✕</Text>
      </Pressable>
    </View>
  );
});

/** Big 3D tile (web .big-action.purple). */
function BigAction({ icon, title, subtitle, onPress }: { icon: string; title: string; subtitle: string; onPress: () => void }) {
  const c = buttonColors.purple;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptic('tap');
        onPress();
      }}
      style={({ pressed }) => [
        styles.big,
        { backgroundColor: c.bg, borderColor: c.border },
        pressed && { borderBottomWidth: 2, transform: [{ translateY: 3 }] },
      ]}
    >
      <Text style={styles.bigIcon}>{icon}</Text>
      <View style={styles.bigText}>
        <Text style={[styles.bigTitle, { color: c.text }]}>{title}</Text>
        <Text style={[styles.bigSub, { color: c.text }]}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  emptyWrap: { padding: space.screen, gap: space.lg },
  list: { paddingHorizontal: space.screen, paddingBottom: space.xl },
  head: { gap: space.lg, paddingTop: space.screen, paddingBottom: space.xs },
  title: { fontSize: font.size.h2, fontWeight: font.weight.heavy },
  small: { fontSize: font.size.sm, fontWeight: font.weight.medium },
  body: { fontSize: font.size.base, lineHeight: font.size.base * font.lineHeight },
  searchRow: { flexDirection: 'row', gap: space.md, alignItems: 'stretch' },
  input: { flex: 1, borderWidth: 2, borderRadius: radii.lg, paddingHorizontal: 14, paddingVertical: space.lg, fontSize: font.size.base },
  iconBtn: { minHeight: 0, paddingHorizontal: space.lg, paddingVertical: space.md },
  chips: { gap: space.sm, paddingVertical: space.xxs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderStartWidth: 6,
    borderRadius: radii.lg,
    marginVertical: space.md / 2 + space.xxs,
  },
  rowMain: { flex: 1, minWidth: 0, gap: space.xxs, paddingVertical: space.ml, paddingHorizontal: space.lg, alignItems: 'flex-start' },
  de: { fontSize: font.size.lg },
  tr: { fontSize: font.size.base, alignSelf: 'stretch' },
  trHidden: { letterSpacing: 3 },
  rtl: { writingDirection: 'rtl' },
  remove: { paddingVertical: space.lg, paddingHorizontal: 14 },
  removeText: { fontSize: font.size.lg },
  big: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: space.xl, borderRadius: radii.xl, borderBottomWidth: 5 },
  bigIcon: { fontSize: 32 },
  bigText: { flex: 1 },
  bigTitle: { fontSize: font.size.base * 1.15, fontWeight: font.weight.heavy },
  bigSub: { fontSize: font.size.sm, opacity: 0.9 },
});
