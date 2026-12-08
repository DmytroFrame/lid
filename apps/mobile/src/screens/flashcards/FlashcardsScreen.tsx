import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown, FlipInEasyY, ZoomIn } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useT } from '@lid/core/i18n';
import { inQuestionTopic, poolFor, useQuestions, type Question } from '@lid/core/questions';
import { activeCards, getState, useStore, type CardState, type Numbering } from '@lid/core/store';
import { reviewCard } from '@lid/core/sync';
import { font, radii, space } from '@lid/tokens/theme';
import type { RootStackParamList } from '../../navigation';
import { Button, Chip, Loader } from '../../ui';
import { haptic } from '../../lib/haptics';
import { useDir } from '../profile/dir';
import {
  Explanation,
  MemoryHint,
  QuestionBadge,
  QuestionImage,
  SessionFoot,
  SessionScreen,
  SessionTop,
  TranslatableText,
  TrLine,
  WordPopoverProvider,
  themedStyles,
  useMoreBelow,
} from '../question';

const DECK_SIZE = 20;

/** Due cards first (most overdue first), then new ones in catalogue order. */
function buildDeck(
  pool: Question[],
  cards: Record<string, CardState>,
  topic: string | null,
  numbering: Numbering,
): Question[] {
  const now = Date.now();
  const list = topic ? pool.filter((q) => inQuestionTopic(q, topic, numbering)) : pool;
  const due = list
    .filter((q) => cards[q.id] && cards[q.id].due <= now)
    .sort((a, b) => cards[a.id].due - cards[b.id].due);
  const fresh = list.filter((q) => !cards[q.id]);
  return [...due, ...fresh].slice(0, DECK_SIZE);
}

export function FlashcardsScreen({ route }: NativeStackScreenProps<RootStackParamList, 'Flashcards'>) {
  return (
    <WordPopoverProvider>
      <Flashcards topic={route.params?.topic ?? null} />
    </WordPopoverProvider>
  );
}

function Flashcards({ topic }: { topic: string | null }) {
  const all = useQuestions();
  const state = useStore((s) => s.settings.state);
  const numbering = useStore((s) => s.settings.numbering);
  const [round, setRound] = useState(0);
  const deck = useMemo(
    () => (all ? buildDeck(poolFor(all, state), activeCards(getState()), topic, numbering) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, state, topic, numbering, round],
  );
  const restart = useCallback(() => setRound((r) => r + 1), []);
  if (!deck) return <Loader />;
  return <Deck key={round} initial={deck} onRestart={restart} />;
}

function Deck({ initial, onRestart }: { initial: Question[]; onRestart: () => void }) {
  const t = useT();
  const s = useStyles();
  const dir = useDir();
  const navigation = useNavigation();
  const [queue, setQueue] = useState(initial);
  const [flipped, setFlipped] = useState(false);
  const [showTr, setShowTr] = useState(false);
  const translateAll = useCallback(() => setShowTr(true), []);
  const flip = useCallback(() => setFlipped(true), []);
  const [stats, setStats] = useState({ knew: 0, missed: 0 });
  const q = queue[0];
  const scroll = useMoreBelow();
  const quit = useCallback(() => navigation.goBack(), [navigation]);

  useEffect(() => {
    scroll.props.ref.current?.scrollTo({ y: 0, animated: false });
  }, [q?.id, scroll.props.ref]);

  if (!q) {
    return (
      <SessionScreen>
        <View style={s.hero}>
          <Animated.Text entering={ZoomIn.duration(700)} style={s.bigEmoji}>
            🃏
          </Animated.Text>
          <Text style={s.h2}>{t.cardsDone}</Text>
          <Text style={s.score}>
            ✅ {stats.knew} · ❌ {stats.missed}
          </Text>
        </View>
        <SessionFoot>
          <Button title={`${t.flashcards} +${DECK_SIZE}`} onPress={onRestart} />
          <Button title={t.backHome} variant="ghost" onPress={quit} />
        </SessionFoot>
      </SessionScreen>
    );
  }

  const answer = (knew: boolean) => {
    haptic(knew ? 'success' : 'tap');
    reviewCard(q.id, knew);
    setStats((st) => (knew ? { ...st, knew: st.knew + 1 } : { ...st, missed: st.missed + 1 }));
    // A missed card comes back at the end of this session.
    setQueue(([head, ...rest]) => (knew ? rest : [...rest, head]));
    setFlipped(false);
    setShowTr(false);
  };

  return (
    <SessionScreen>
      <SessionTop
        progress={stats.knew / initial.length}
        onClose={quit}
        right={
          <Text style={s.counter}>
            {queue.length} {t.cardsLeft}
          </Text>
        }
      />

      <ScrollView {...scroll.props} style={s.flex} contentContainerStyle={s.body}>
        <Animated.View
          key={`${q.id}-${flipped}`}
          entering={flipped ? FlipInEasyY.duration(350) : FadeInDown.duration(250)}
        >
          <Pressable onPress={flipped ? undefined : flip} disabled={flipped} style={s.card} accessibilityRole="button">
            <View style={[s.meta, dir.row]}>
              <QuestionBadge q={q} />
            </View>
            <TranslatableText
              qid={q.id}
              text={q.q}
              onTranslateAll={translateAll}
              onPress={flipped ? undefined : flip}
              style={s.qText}
            />
            {showTr && <TrLine q={q} part="q" large />}
            <QuestionImage q={q} />
            {flipped ? (
              <View style={s.answer}>
                <Text style={[s.answerText, dir.rtl && s.alignEnd]}>
                  ✅ <TranslatableText qid={q.id} text={q.a[q.s]} style={s.answerText} />
                </Text>
                {showTr && <TrLine q={q} part={q.s} />}
              </View>
            ) : (
              <Text style={s.hint}>{t.flashcardsHint}</Text>
            )}
          </Pressable>
        </Animated.View>

        {flipped && (
          <View style={[s.tools, dir.row]}>
            <Chip
              label={`🌐 ${showTr ? t.hideTranslation : t.showTranslation}`}
              on={showTr}
              onPress={() => setShowTr((v) => !v)}
            />
            <MemoryHint key={q.id} q={q} />
          </View>
        )}
        {showTr && flipped && <Explanation q={q} />}
      </ScrollView>

      <SessionFoot more={scroll.more} onMore={scroll.scrollDown}>
        {flipped ? (
          <View style={[s.row, dir.row]}>
            <Button title={t.didntKnow} variant="danger" haptics={false} style={s.flex} onPress={() => answer(false)} />
            <Button title={t.knew} haptics={false} style={s.flex} onPress={() => answer(true)} />
          </View>
        ) : (
          <Button title={t.showAnswer} onPress={flip} />
        )}
      </SessionFoot>
    </SessionScreen>
  );
}

const useStyles = themedStyles((t) => ({
  flex: { flex: 1 },
  body: { paddingHorizontal: space.screen, paddingBottom: space.xl, gap: space.md },
  counter: { color: t.muted, fontSize: font.size.sm },
  card: {
    borderWidth: 2,
    borderBottomWidth: 5,
    borderColor: t.border,
    borderRadius: 22,
    padding: 18,
    minHeight: 260,
    justifyContent: 'center',
    backgroundColor: t.surface,
  },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xs },
  qText: {
    color: t.text,
    fontSize: font.size.base * 1.3,
    lineHeight: font.size.base * 1.3 * 1.35,
    fontWeight: font.weight.heavy,
    marginVertical: space.md,
  },
  answer: {
    marginTop: space.lg,
    paddingHorizontal: 14,
    paddingVertical: space.lg,
    borderRadius: radii.lg,
    backgroundColor: t.greenSoft,
  },
  answerText: {
    color: t.greenDark,
    fontWeight: font.weight.heavy,
    fontSize: font.size.base * 1.15,
    writingDirection: 'ltr',
  },
  alignEnd: { textAlign: 'right' },
  hint: { color: t.muted, fontSize: font.size.sm, textAlign: 'center' },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: space.xxl, gap: space.md },
  bigEmoji: { fontSize: 80, lineHeight: 96, textAlign: 'center' },
  h2: { color: t.text, fontSize: font.size.h2, fontWeight: font.weight.heavy, textAlign: 'center' },
  score: { color: t.text, fontSize: font.size.base * 1.3 },
}));
