import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { SlideInDown, ZoomIn } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { DAILY_GOAL } from '@lid/shared/constants';
import { useT } from '@lid/core/i18n';
import { pickExam, pickLesson, pickMistakes } from '@lid/core/learn';
import { answerOrder, inQuestionTopic, poolFor, useQuestions, type Question } from '@lid/core/questions';
import { activeProgress, getState, updateSettings, useStore } from '@lid/core/store';
import { displayStats, flush, recordAnswer, recordExam } from '@lid/core/sync';
import { font, radii, space } from '@lid/tokens/theme';
import type { Mode, RootStackParamList } from '../../navigation';
import { Button, Chip, Loader } from '../../ui';
import { haptic } from '../../lib/haptics';
import { useDir } from '../profile/dir';
import {
  Burst,
  Explanation,
  Jolted,
  LETTERS,
  MemoryHint,
  QuestionBadge,
  QuestionImage,
  SessionFoot,
  SessionScreen,
  SessionTop,
  Tip,
  TranslatableText,
  TrLine,
  WordPopoverProvider,
  alpha,
  themedStyles,
  useMoreBelow,
  type Jolt,
} from '../question';

const EXAM_SECONDS = 60 * 60;
const EXAM_PASS = 17;

export function PracticeScreen({ route }: NativeStackScreenProps<RootStackParamList, 'Practice'>) {
  return (
    <WordPopoverProvider>
      <Practice mode={route.params.mode} topic={route.params.topic ?? null} />
    </WordPopoverProvider>
  );
}

function Practice({ mode, topic }: { mode: Mode; topic: string | null }) {
  const all = useQuestions();
  const state = useStore((s) => s.settings.state);
  const numbering = useStore((s) => s.settings.numbering);
  const [round, setRound] = useState(0);
  // Pick once per session; later progress updates must not reshuffle the running lesson.
  const questions = useMemo(() => {
    if (!all) return null;
    const full = poolFor(all, state);
    const pool = topic && mode !== 'exam' ? full.filter((q) => inQuestionTopic(q, topic, numbering)) : full;
    const progress = activeProgress(getState());
    if (mode === 'exam') return pickExam(pool);
    if (mode === 'mistakes') return pickMistakes(pool, progress);
    return pickLesson(pool, progress);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, state, numbering, mode, topic, round]);
  const restart = useCallback(() => setRound((r) => r + 1), []);

  if (!questions) return <Loader />;
  return <Session key={round} questions={questions} mode={mode} onRestart={restart} />;
}

type Result = { q: Question; choice: number };
type AnswerState = 'idle' | 'selected' | 'correct' | 'wrong';

function Session({ questions, mode, onRestart }: { questions: Question[]; mode: Mode; onRestart: () => void }) {
  const t = useT();
  const s = useStyles();
  const dir = useDir();
  const navigation = useNavigation();
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [showTr, setShowTr] = useState(false);
  const [showExpl, setShowExpl] = useState(false);
  const translateAll = useCallback(() => setShowTr(true), []);
  const [results, setResults] = useState<Result[]>([]);
  const [startedAt] = useState(() => Date.now());
  const deadline = startedAt + EXAM_SECONDS * 1000;
  const saved = useRef(false);
  const hintSeen = useStore((st) => st.settings.hintSeen);
  const numbering = useStore((st) => st.settings.numbering);
  const exam = mode === 'exam';
  const done = index >= questions.length;
  const q = questions[index];
  const order = q ? answerOrder(q, numbering) : [];
  const scroll = useMoreBelow();
  const quit = useCallback(() => navigation.goBack(), [navigation]);
  const endExam = useCallback(() => setIndex(questions.length), [questions.length]);

  useEffect(() => {
    if (!done) return;
    if (exam && !saved.current) {
      saved.current = true;
      recordExam(
        results.map((r) => ({ qid: r.q.id, choice: r.choice, correct: r.choice === r.q.s })),
        Math.round((Date.now() - startedAt) / 1000),
      );
    }
    flush();
  }, [done, exam, results, startedAt]);

  // A new question starts at the top.
  useEffect(() => {
    scroll.props.ref.current?.scrollTo({ y: 0, animated: false });
  }, [index, scroll.props.ref]);

  if (questions.length === 0) {
    return (
      <SessionScreen>
        <View style={s.center}>
          <Text style={s.bigEmoji}>🎉</Text>
          <Text style={s.text}>{t.noMistakes}</Text>
          <Button title={t.backHome} onPress={quit} />
        </View>
      </SessionScreen>
    );
  }

  if (done) return <Summary results={results} mode={mode} onRestart={onRestart} />;

  const advance = () => {
    setIndex((i) => i + 1);
    setSelected(null);
    setChecked(false);
    setShowTr(false);
    setShowExpl(false);
  };

  const commit = () => {
    if (selected === null) return;
    const correct = selected === q.s;
    recordAnswer(q.id, selected, correct);
    setResults((r) => [...r, { q, choice: selected }]);
    if (!hintSeen) updateSettings({ hintSeen: true });
    if (exam) return advance();
    haptic(correct ? 'success' : 'error');
    setChecked(true);
  };

  const correct = selected === q.s;
  return (
    <SessionScreen>
      <SessionTop
        progress={index / questions.length}
        onClose={quit}
        right={
          exam ? (
            <Timer deadline={deadline} onEnd={endExam} />
          ) : (
            <Text style={s.counter}>
              {index + 1}/{questions.length}
            </Text>
          )
        }
      />

      <ScrollView {...scroll.props} style={s.flex} contentContainerStyle={s.body}>
        <View style={[s.meta, dir.row]}>
          <QuestionBadge q={q} />
          <Chip
            label={`🌐 ${showTr ? t.hideTranslation : t.showTranslation}`}
            on={showTr}
            onPress={() => setShowTr((v) => !v)}
          />
        </View>
        <TranslatableText qid={q.id} text={q.q} onTranslateAll={translateAll} style={s.qText} />
        {showTr && <TrLine q={q} part="q" large />}
        <QuestionImage q={q} />
        {!hintSeen && index === 0 && <Tip>{`💡 ${t.longPressHint}`}</Tip>}

        <View style={s.answers}>
          {order.map((i, pos) => {
            let st: AnswerState = 'idle';
            if (checked && i === q.s) st = 'correct';
            else if (checked && i === selected) st = 'wrong';
            else if (i === selected) st = 'selected';
            return (
              <Answer
                key={i}
                q={q}
                i={i}
                pos={pos}
                state={st}
                jolt={st === 'correct' && correct ? 'pop' : st === 'wrong' ? 'shake' : null}
                burst={checked && correct && i === q.s}
                disabled={checked}
                showTr={showTr}
                onPick={setSelected}
                onTranslateAll={translateAll}
              />
            );
          })}
        </View>
      </ScrollView>

      {checked ? (
        <Animated.View entering={SlideInDown.duration(180)}>
          <SessionFoot style={correct ? s.ok : s.bad}>
            <Animated.Text entering={ZoomIn.duration(300)} style={[s.fbTitle, dir.text, correct ? s.okText : s.badText]}>
              {correct ? `✅ ${t.correct}` : `❌ ${t.wrong}`}
            </Animated.Text>
            {!correct && (
              <Text style={[s.fbAnswer, s.badText, dir.rtl && s.alignEnd]}>
                {LETTERS[order.indexOf(q.s)]}. {q.a[q.s]}
              </Text>
            )}
            <Pressable onPress={() => setShowExpl((v) => !v)} accessibilityRole="button" hitSlop={6}>
              <Text style={[s.summary, dir.text]}>
                {showExpl ? '▾' : dir.rtl ? '◂' : '▸'} {t.explanation}
              </Text>
            </Pressable>
            {showExpl && (
              <ScrollView style={s.explBox} nestedScrollEnabled>
                <Explanation q={q} />
              </ScrollView>
            )}
            <MemoryHint key={q.id} q={q} />
            <Button title={t.next} variant={correct ? 'success' : 'danger'} onPress={advance} />
          </SessionFoot>
        </Animated.View>
      ) : (
        <SessionFoot more={scroll.more} onMore={scroll.scrollDown}>
          <Button title={exam ? t.next : t.check} disabled={selected === null} onPress={commit} haptics={exam} />
        </SessionFoot>
      )}
    </SessionScreen>
  );
}

const Answer = memo(function Answer({
  q,
  i,
  pos,
  state,
  jolt,
  burst,
  disabled,
  showTr,
  onPick,
  onTranslateAll,
}: {
  q: Question;
  i: number;
  pos: number;
  state: AnswerState;
  jolt: Jolt;
  burst: boolean;
  disabled: boolean;
  showTr: boolean;
  onPick: (i: number) => void;
  onTranslateAll: () => void;
}) {
  const s = useStyles();
  const dir = useDir();
  const pick = disabled ? undefined : () => onPick(i);
  return (
    <Jolted kind={jolt}>
      <Pressable
        onPress={pick}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled, selected: state === 'selected' }}
        style={[s.answer, dir.row, state !== 'idle' && s[state]]}
      >
        <View style={s.letter}>
          <Text style={s.letterText}>{LETTERS[pos]}</Text>
        </View>
        <View style={s.flex}>
          <TranslatableText
            qid={q.id}
            text={q.a[i]}
            onTranslateAll={onTranslateAll}
            onPress={pick}
            style={s.answerText}
          />
          {showTr && <TrLine q={q} part={i} />}
        </View>
        {burst && <Burst />}
      </Pressable>
    </Jolted>
  );
});

function Timer({ deadline, onEnd }: { deadline: number; onEnd: () => void }) {
  const s = useStyles();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.round((deadline - now) / 1000));
  useEffect(() => {
    if (left === 0) onEnd();
  }, [left, onEnd]);
  return (
    <Text style={[s.timer, left < 300 && s.timerLow]}>
      ⏱ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </Text>
  );
}

function Summary({ results, mode, onRestart }: { results: Result[]; mode: Mode; onRestart: () => void }) {
  const t = useT();
  const s = useStyles();
  const dir = useDir();
  const navigation = useNavigation();
  const stats = useStore(displayStats);
  const right = results.filter((r) => r.choice === r.q.s).length;
  const wrong = results.filter((r) => r.choice !== r.q.s);
  const exam = mode === 'exam';
  const passed = right >= EXAM_PASS;
  const goalReached = stats.todayCount >= DAILY_GOAL;
  useEffect(() => {
    if (exam ? passed : goalReached) haptic('celebrate');
    // Only once, when the summary appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <SessionScreen>
      <ScrollView style={s.flex} contentContainerStyle={s.body}>
        <View style={s.hero}>
          <Animated.Text entering={ZoomIn.duration(700)} style={s.bigEmoji}>
            {exam ? (passed ? '🏆' : '📚') : goalReached ? '🔥' : '⭐️'}
          </Animated.Text>
          <Text style={s.h1}>{exam ? (passed ? t.examPassed : t.examFailed) : t.sessionDone}</Text>
          <Text style={s.score}>
            {t.score}: <Text style={s.bold}>{right}</Text> / {exam ? 33 : results.length}
          </Text>
          {!exam && (
            <Text style={s.muted}>
              🔥 {stats.streak} {t.dayStreak} · {t.dailyGoal}: {Math.min(stats.todayCount, DAILY_GOAL)}/{DAILY_GOAL}
            </Text>
          )}
        </View>

        {wrong.length > 0 && (
          <View style={s.review}>
            <Text style={[s.h3, dir.text]}>{t.mistakes}</Text>
            {wrong.map(({ q, choice }) => (
              <View key={q.id} style={s.card}>
                <QuestionBadge q={q} />
                <TranslatableText qid={q.id} text={q.q} style={s.qTextSm} />
                <Text style={[s.ansWrong, dir.rtl && s.alignEnd]}>✗ {q.a[choice]}</Text>
                <Text style={[s.ansRight, dir.rtl && s.alignEnd]}>✓ {q.a[q.s]}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <SessionFoot>
        {!exam && <Button title={`${t.learn} +10`} onPress={onRestart} />}
        <Button title={t.backHome} variant="ghost" onPress={() => navigation.goBack()} />
      </SessionFoot>
    </SessionScreen>
  );
}

const useStyles = themedStyles((t) => ({
  flex: { flex: 1 },
  body: { paddingHorizontal: space.screen, paddingBottom: space.xl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl, padding: space.screen },
  text: { color: t.text, fontSize: font.size.base, textAlign: 'center' },
  muted: { color: t.muted, fontSize: font.size.base, textAlign: 'center' },
  bold: { fontWeight: font.weight.heavy },
  /** German (LTR) text placed on the right of an RTL layout. */
  alignEnd: { textAlign: 'right' },
  counter: { color: t.muted, fontSize: font.size.sm },
  timer: { color: t.text, fontWeight: font.weight.heavy, fontVariant: ['tabular-nums'] },
  timerLow: { color: t.red },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    marginBottom: space.xs,
  },
  qText: {
    color: t.text,
    fontSize: font.size.base * 1.3,
    lineHeight: font.size.base * 1.3 * 1.35,
    fontWeight: font.weight.heavy,
    marginVertical: space.md,
  },
  qTextSm: {
    color: t.text,
    fontSize: font.size.base * 1.05,
    fontWeight: font.weight.bold,
    lineHeight: font.size.base * 1.05 * 1.4,
  },
  answers: { gap: space.ml, marginTop: space.xl },
  answer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: t.border,
    borderRadius: radii.card,
    backgroundColor: t.surface,
    paddingHorizontal: 14,
    paddingVertical: space.lg,
    minHeight: 60,
  },
  selected: { borderColor: t.blue, backgroundColor: alpha(t.blue, 0.12) },
  correct: { borderColor: t.green, backgroundColor: t.greenSoft },
  wrong: { borderColor: t.red, backgroundColor: t.redSoft },
  letter: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    borderWidth: 2,
    borderColor: t.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterText: { fontSize: font.size.base * 0.85, fontWeight: font.weight.heavy, color: t.muted },
  answerText: {
    color: t.text,
    fontSize: font.size.base * 1.02,
    fontWeight: font.weight.semibold,
    lineHeight: font.size.base * 1.02 * 1.4,
  },
  ok: { backgroundColor: t.greenSoft, borderTopColor: 'transparent' },
  bad: { backgroundColor: t.redSoft, borderTopColor: 'transparent' },
  okText: { color: t.greenDark },
  badText: { color: t.redDark },
  fbTitle: { fontWeight: font.weight.black, fontSize: font.size.base * 1.25 },
  fbAnswer: { fontWeight: font.weight.bold, fontSize: font.size.base, writingDirection: 'ltr' },
  summary: { fontWeight: font.weight.heavy, color: t.muted, paddingVertical: space.xs },
  explBox: { maxHeight: 220 },
  hero: { alignItems: 'center', paddingVertical: space.xxl, gap: space.md },
  bigEmoji: { fontSize: 80, lineHeight: 96, textAlign: 'center' },
  h1: { color: t.text, fontSize: font.size.h1, fontWeight: font.weight.heavy, textAlign: 'center' },
  h3: { color: t.text, fontSize: font.size.lg, fontWeight: font.weight.heavy },
  score: { color: t.text, fontSize: font.size.base * 1.3 },
  review: { gap: space.lg },
  card: {
    borderWidth: 2,
    borderBottomWidth: 4,
    borderColor: t.border,
    borderRadius: radii.card,
    backgroundColor: t.surface,
    padding: space.xl,
    gap: space.sm,
  },
  ansWrong: { color: t.red, fontWeight: font.weight.bold, writingDirection: 'ltr' },
  ansRight: { color: t.greenDark, fontWeight: font.weight.bold, writingDirection: 'ltr' },
}));
