import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, FlipInEasyY } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { RTL_LANGS } from '@lid/shared/constants';
import { useT } from '@lid/core/i18n';
import { activeVocab, getState, useStore } from '@lid/core/store';
import { reviewWord, type VocabWord } from '@lid/core/vocab';
import { font, layout, space } from '@lid/tokens/theme';
import { useTheme } from '../../theme';
import { Button, GermanWord, ProgressBar } from '../../ui';

const DECK_SIZE = 20;
const CARD_PADDING = 18;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Quick flashcards for dictionary words: German (coloured by gender) → translation. */
export function VocabCardsScreen() {
  const [round, setRound] = useState(0);
  const [all, setAll] = useState(false);
  const deck = useMemo(() => {
    const now = Date.now();
    const words = Object.values(activeVocab(getState())).filter((w) => !w.deleted);
    // Normally only due words, most overdue first; "practise all" takes a random selection instead.
    return all ? shuffle(words).slice(0, DECK_SIZE) : words.filter((w) => w.due <= now).sort((a, b) => a.due - b.due).slice(0, DECK_SIZE);
  }, [round, all]);
  return (
    <Deck
      key={`${round}-${all}`}
      initial={deck}
      onRestart={(everything) => {
        setAll(everything);
        setRound((r) => r + 1);
      }}
    />
  );
}

function Deck({ initial, onRestart }: { initial: VocabWord[]; onRestart: (all: boolean) => void }) {
  const s = useT();
  const t = useTheme();
  const navigation = useNavigation();
  const vocab = useStore(activeVocab);
  const [queue, setQueue] = useState(() => initial.map((w) => w.id));
  const [flipped, setFlipped] = useState(false);
  const [stats, setStats] = useState({ knew: 0, missed: 0 });
  const w = queue.length ? vocab[queue[0]] : undefined;
  const close = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs'));

  if (!w) {
    return (
      <SafeAreaView style={[styles.fill, { backgroundColor: t.bg }]} edges={['top', 'bottom']}>
        <View style={styles.summary}>
          <Text style={styles.bigEmoji}>📖</Text>
          <Text style={[styles.h2, { color: t.text }]}>{initial.length ? s.cardsDone : s.vocabDone}</Text>
          {initial.length > 0 && (
            <Text style={[styles.score, { color: t.text }]}>
              ✅ {stats.knew} · ❌ {stats.missed}
            </Text>
          )}
        </View>
        <View style={[styles.foot, { borderTopColor: t.border }]}>
          <Button title={s.practiceAll} onPress={() => onRestart(true)} />
          <Button title={s.vocab} variant="ghost" onPress={close} />
        </View>
      </SafeAreaView>
    );
  }

  const answer = (knew: boolean) => {
    reviewWord(w.id, knew);
    setStats((st) => (knew ? { ...st, knew: st.knew + 1 } : { ...st, missed: st.missed + 1 }));
    // A missed word comes back at the end of this session.
    setQueue(([head, ...rest]) => (knew ? rest : [...rest, head]));
    setFlipped(false);
  };

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: t.bg }]} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={s.quit} hitSlop={12}>
          <Text style={[styles.close, { color: t.muted }]}>✕</Text>
        </Pressable>
        <ProgressBar value={stats.knew / initial.length} color={t.brand} />
        <Text style={[styles.small, { color: t.muted }]}>
          {queue.length} {s.cardsLeft}
        </Text>
      </View>

      <View style={styles.body}>
        <WordCard key={`${w.id}-${flipped}`} w={w} flipped={flipped} onFlip={() => setFlipped(true)} hint={s.flashcardsHint} />
      </View>

      <View style={[styles.foot, { borderTopColor: t.border }]}>
        {flipped ? (
          <View style={styles.row}>
            <Button title={s.didntKnow} variant="danger" block={false} style={styles.half} onPress={() => answer(false)} />
            <Button title={s.knew} block={false} style={styles.half} onPress={() => answer(true)} />
          </View>
        ) : (
          <Button title={s.showAnswer} onPress={() => setFlipped(true)} />
        )}
      </View>
    </SafeAreaView>
  );
}

/** One card, re-mounted per side so it plays the web's cardIn / flip animation on the UI thread. */
function WordCard({ w, flipped, onFlip, hint }: { w: VocabWord; flipped: boolean; onFlip: () => void; hint: string }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const size = wordFontSize(w.word, Math.min(width, layout.maxWidth) - space.screen * 2 - CARD_PADDING * 2 - 4);
  return (
    <Animated.View entering={flipped ? FlipInEasyY.duration(350) : FadeInDown.duration(250)}>
      <Pressable
        disabled={flipped}
        onPress={onFlip}
        accessibilityRole="button"
        style={[styles.card, { borderColor: t.border, backgroundColor: t.surface }]}
      >
        {/* Outer text: shrink-to-fit as a last resort, so a long compound never clips or breaks mid-word. */}
        <Text style={[styles.de, { fontSize: size }]} numberOfLines={w.word.split(/\s+/).length} adjustsFontSizeToFit minimumFontScale={0.6}>
          <GermanWord word={w.word} gender={w.gender} style={{ fontSize: size }} />
        </Text>
        {flipped ? (
          <Text style={[styles.tr, { color: t.text }, RTL_LANGS.includes(w.lang) && styles.rtl]}>{w.translation}</Text>
        ) : (
          <Text style={[styles.small, styles.center, { color: t.muted }]}>{hint}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

/**
 * Font size for the German word: 32 like the web, 25.6 for words longer than 14 letters (web .long),
 * and smaller still when the longest word wouldn't fit on one line of the card (≈0.62 em per bold letter).
 */
function wordFontSize(word: string, available: number) {
  const longest = Math.max(...word.split(/\s+/).map((x) => x.length));
  const base = longest > 14 ? font.size.h1 : font.size.display;
  return Math.max(14, Math.min(base, Math.floor(available / (longest * 0.62))));
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.screen, paddingVertical: space.md },
  close: { fontSize: 22, paddingHorizontal: space.md },
  small: { fontSize: font.size.sm, lineHeight: font.size.sm * font.lineHeight },
  center: { textAlign: 'center' },
  body: { flex: 1, paddingHorizontal: space.screen, paddingTop: space.lg, maxWidth: layout.maxWidth, width: '100%', alignSelf: 'center' },
  card: {
    minHeight: 260,
    borderWidth: 2,
    borderBottomWidth: 5,
    borderRadius: 22,
    padding: CARD_PADDING,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xl,
  },
  de: { textAlign: 'center', alignSelf: 'stretch' },
  tr: { fontSize: font.size.base * 1.4, fontWeight: font.weight.bold, textAlign: 'center' },
  rtl: { writingDirection: 'rtl' },
  foot: { padding: space.screen, gap: space.md, borderTopWidth: 2 },
  row: { flexDirection: 'row', gap: space.md },
  half: { flex: 1 },
  summary: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.xxl },
  bigEmoji: { fontSize: 80 },
  h2: { fontSize: font.size.h2, fontWeight: font.weight.heavy, textAlign: 'center' },
  score: { fontSize: font.size.base * 1.3 },
});
