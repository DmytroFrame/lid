import {
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import {
  NavigationContainerRefContext,
  type NavigationContainerRef,
  type ParamListBase,
} from '@react-navigation/native';
import type { LiveState } from '@lid/shared/live';
import { useT } from '@lid/core/i18n';
import { liveSend, useLive } from '@lid/core/live';
import { answerOrder, useQuestions, type Question } from '@lid/core/questions';
import { useStore } from '@lid/core/store';
import { font, layout, palette, radii, space } from '@lid/tokens/theme';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme';
import { Avatar, Chip } from '../../ui';
import { LiveDot } from './LiveDot';
import { LETTERS, QuestionImage, TranslatableText, TrLine, WordPopoverProvider } from '../question';
import { VoteBars } from './VoteBars';

/**
 * Takes over the screen for everyone online while a teacher runs a live test: waiting screen, then the
 * question with tappable answers, then the result. Can be minimised to a pill; a new question reopens it.
 * Android's back button minimises too (like the web's ⌄): it never drops the student out of the test.
 */
export function LiveOverlay() {
  const s = useT();
  const nav = useContext(NavigationContainerRefContext);
  const route = useRouteName(nav);
  const { state } = useLive();
  const [minimized, setMinimized] = useState(false);
  const [showTr, setShowTr] = useState(false);
  const lastKey = useRef('');
  // Stable, so the memoised word-by-word texts only re-render when the live state changes.
  const toggleTr = useCallback(() => setShowTr((v) => !v), []);
  const showAllTr = useCallback(() => setShowTr(true), []);
  const minimize = useCallback(() => setMinimized(true), []);

  const key = `${state?.phase}|${state?.qid}`;
  useEffect(() => {
    if (!state || key === lastKey.current) return;
    lastKey.current = key;
    // A new question always comes back to the front, with a nudge.
    if (state.phase === 'question') {
      setMinimized(false);
      setShowTr(false);
      haptic('tap');
    }
    if (state.phase === 'results' && state.myVote !== null)
      haptic(state.myVote === state.correct ? 'success' : 'error');
  }, [key, state]);

  const hidden = !state || state.phase === 'idle' || route === 'Teach';
  const full = !hidden && !state.canTeach && !minimized;
  useEffect(() => {
    if (!full) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setMinimized(true);
      return true;
    });
    return () => sub.remove();
  }, [full]);

  if (hidden) return null;

  if (!full) {
    return (
      <Layer fullScreen={false}>
        <LivePill
          label={state.canTeach ? s.backToLive : s.liveTest}
          onPress={() => (state.canTeach ? nav?.navigate('Teach') : setMinimized(false))}
        />
      </Layer>
    );
  }

  return (
    <Layer fullScreen>
      <LiveScreen state={state} showTr={showTr} onToggleTr={toggleTr} onShowAllTr={showAllTr} onMinimize={minimize} />
    </Layer>
  );
}

/** Name of the focused route, re-read on every navigation state change. */
function useRouteName(nav: NavigationContainerRef<ParamListBase> | undefined): string | undefined {
  const subscribe = useCallback((cb: () => void) => (nav ? nav.addListener('state', cb) : () => {}), [nav]);
  return useSyncExternalStore(subscribe, () => (nav?.isReady() ? nav.getCurrentRoute()?.name : undefined));
}

/**
 * Layer above everything. On iOS a native window, so it also covers native-stack modals (Practice,
 * Flashcards…); on Android a last-child absolute view, which is above them already. The pill is a direct,
 * pill-sized child: iOS passes touches through the overlay window only where no child view lies.
 */
function Layer({ children, fullScreen }: { children: ReactNode; fullScreen: boolean }) {
  const content = fullScreen ? <View style={styles.layer}>{children}</View> : children;
  return Platform.OS === 'ios' ? <FullWindowOverlay>{content}</FullWindowOverlay> : content;
}

function LivePill({ label, onPress }: { label: string; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      style={[styles.pillWrap, { bottom: insets.bottom + layout.tabBarHeight + space.lg }]}
    >
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.pill, pressed && { transform: [{ scale: 0.96 }] }]}
      >
        <LiveDot />
        <Text style={styles.pillText}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

function LiveScreen({
  state,
  showTr,
  onToggleTr,
  onShowAllTr,
  onMinimize,
}: {
  state: LiveState;
  showTr: boolean;
  onToggleTr: () => void;
  onShowAllTr: () => void;
  onMinimize: () => void;
}) {
  const s = useT();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const all = useQuestions();
  const q = state.qid && all ? all.find((x) => x.id === state.qid) : undefined;
  const qStyle = useMemo(() => [styles.qText, { color: t.text }], [t]);

  return (
    <Animated.View
      entering={SlideInDown.duration(250)}
      style={[styles.screen, { backgroundColor: t.bg }]}
      accessibilityViewIsModal
      importantForAccessibility="yes"
    >
      {/* Long-press a word for its translation (and to add it to the dictionary), like in practice. */}
      <WordPopoverProvider>
        <ScrollView
          key={state.qid ?? 'waiting'}
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxl },
          ]}
        >
          <View style={styles.head}>
            <View style={styles.badge}>
              <LiveDot />
              <Text style={styles.badgeText}>{s.liveTest}</Text>
            </View>
            {state.teacher && (
              <View style={styles.teacher}>
                <Avatar emoji={state.teacher.emoji} color={state.teacher.color} size={26} />
                <Text style={[styles.teacherName, { color: t.muted }]} numberOfLines={1}>
                  {state.teacher.name}
                </Text>
              </View>
            )}
            <Pressable
              onPress={onMinimize}
              accessibilityRole="button"
              accessibilityLabel={s.minimize}
              hitSlop={12}
              style={styles.close}
            >
              <Text style={[styles.closeText, { color: t.muted }]}>⌄</Text>
            </Pressable>
          </View>
          <Text style={[styles.online, { color: t.muted }]}>
            👥 {state.online} {s.online}
          </Text>

          {state.phase === 'waiting' && (
            <View style={styles.waiting}>
              <Text style={styles.bigEmoji}>⏳</Text>
              <Text style={[styles.body, { color: t.text }]}>{s.waitingTeacher}</Text>
            </View>
          )}

          {q && state.phase === 'question' && (
            <QuestionPhase
              q={q}
              myVote={state.myVote}
              showTr={showTr}
              onToggleTr={onToggleTr}
              onShowAllTr={onShowAllTr}
            />
          )}

          {q && state.phase === 'results' && state.counts && (
            <>
              <Verdict myVote={state.myVote} correct={state.correct} />
              <TranslatableText qid={q.id} text={q.q} style={qStyle} />
              <VoteBars q={q} counts={state.counts} correct={state.correct} myVote={state.myVote} />
            </>
          )}
        </ScrollView>
      </WordPopoverProvider>
    </Animated.View>
  );
}

function QuestionPhase({
  q,
  myVote,
  showTr,
  onToggleTr,
  onShowAllTr,
}: {
  q: Question;
  myVote: number | null;
  showTr: boolean;
  onToggleTr: () => void;
  onShowAllTr: () => void;
}) {
  const s = useT();
  const t = useTheme();
  const numbering = useStore((st) => st.settings.numbering);
  const qStyle = useMemo(() => [styles.qText, { color: t.text }], [t]);
  return (
    <>
      <View style={styles.chipRow}>
        <Chip label={`🌐 ${showTr ? s.hideTranslation : s.showTranslation}`} on={showTr} onPress={onToggleTr} />
      </View>
      <View>
        <TranslatableText qid={q.id} text={q.q} onTranslateAll={onShowAllTr} style={qStyle} />
        {showTr && <TrLine q={q} part="q" large />}
      </View>
      <QuestionImage q={q} />
      <View style={styles.answers}>
        {answerOrder(q, numbering).map((i, pos) => (
          <LiveAnswer
            key={i}
            q={q}
            index={i}
            letter={LETTERS[pos]}
            selected={myVote === i}
            showTr={showTr}
            onShowAllTr={onShowAllTr}
          />
        ))}
      </View>
      {myVote !== null && (
        <View style={styles.hint}>
          <Text style={[styles.hintText, { color: t.text }]}>✓ {s.voteAccepted}</Text>
        </View>
      )}
    </>
  );
}

/** One answer button; its words are long-pressable, a short tap anywhere votes. */
const LiveAnswer = memo(function LiveAnswer({
  q,
  index,
  letter,
  selected,
  showTr,
  onShowAllTr,
}: {
  q: Question;
  index: number;
  letter: string;
  selected: boolean;
  showTr: boolean;
  onShowAllTr: () => void;
}) {
  const t = useTheme();
  const textStyle = useMemo(() => [styles.answerText, { color: t.text }], [t]);
  const vote = useCallback(() => {
    haptic('tap');
    liveSend({ t: 'vote', choice: index });
  }, [index]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={vote}
      style={({ pressed }) => [
        styles.answer,
        { borderColor: t.border, backgroundColor: t.surface },
        selected && {
          borderColor: t.blue,
          backgroundColor: t.dark ? 'rgba(28, 176, 246, 0.16)' : 'rgba(28, 176, 246, 0.12)',
        },
        pressed && styles.answerPressed,
      ]}
    >
      <View style={[styles.letter, { borderColor: selected ? t.blue : t.border }]}>
        <Text style={[styles.letterText, { color: selected ? t.blue : t.muted }]}>{letter}</Text>
      </View>
      <View style={styles.answerCol}>
        <TranslatableText qid={q.id} text={q.a[index]} onTranslateAll={onShowAllTr} onPress={vote} style={textStyle} />
        {showTr && <TrLine q={q} part={index} />}
      </View>
    </Pressable>
  );
});

function Verdict({ myVote, correct }: { myVote: number | null; correct: number | null }) {
  const s = useT();
  const t = useTheme();
  const ok = myVote !== null && myVote === correct;
  const bg = myVote === null ? t.surface2 : ok ? t.greenSoft : t.redSoft;
  const color = myVote === null ? t.text : ok ? t.greenDark : t.redDark;
  return (
    <View style={[styles.verdict, { backgroundColor: bg }]}>
      <Text style={[styles.verdictText, { color }]}>
        {myVote === null ? s.noVote : ok ? `✅ ${s.liveCorrect}` : `❌ ${s.liveWrong}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1000 },
  screen: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  content: {
    paddingHorizontal: space.screen,
    gap: space.md,
    maxWidth: layout.maxWidth,
    width: '100%',
    alignSelf: 'center',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.ml },
  badge: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badgeText: { color: palette.red, fontWeight: font.weight.heavy, fontSize: font.size.base },
  teacher: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 },
  teacherName: { fontWeight: font.weight.bold, flexShrink: 1 },
  close: { marginStart: 'auto', paddingHorizontal: space.md },
  closeText: { fontSize: 26, lineHeight: 30 },
  online: { fontSize: font.size.sm, marginTop: space.xs, marginBottom: space.md },
  waiting: { alignItems: 'center', paddingVertical: 60, gap: space.lg },
  bigEmoji: { fontSize: 80 },
  body: { fontSize: font.size.base, textAlign: 'center' },
  chipRow: { flexDirection: 'row' },
  qText: { fontSize: font.size.base * 1.3, lineHeight: font.size.base * 1.3 * 1.35, fontWeight: font.weight.heavy },
  answers: { gap: space.ml, marginTop: space.xl },
  answer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    borderWidth: 2,
    borderBottomWidth: 4,
    borderRadius: radii.card,
    paddingHorizontal: 14,
    paddingVertical: space.lg,
    minHeight: 60,
  },
  answerPressed: { transform: [{ translateY: 2 }], borderBottomWidth: 2 },
  letter: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterText: { fontSize: font.size.sm, fontWeight: font.weight.heavy },
  answerCol: { flex: 1 },
  answerText: { fontSize: font.size.base * 1.02, fontWeight: font.weight.semibold },
  hint: {
    backgroundColor: 'rgba(255, 200, 0, 0.2)',
    paddingVertical: space.ml,
    paddingHorizontal: space.lg,
    borderRadius: radii.md,
  },
  hintText: { fontSize: font.size.md },
  verdict: { paddingVertical: space.lg, paddingHorizontal: 14, borderRadius: radii.lg, marginBottom: space.md },
  verdictText: { fontSize: font.size.base * 1.3, fontWeight: font.weight.black },
  // Absolute without left/right: Yoga centres it via alignSelf, and it stays only as wide as the pill.
  pillWrap: { position: 'absolute', alignSelf: 'center', zIndex: 1000 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.ml,
    paddingHorizontal: space.xl,
    borderRadius: radii.pill,
    backgroundColor: palette.ink,
    shadowColor: palette.black,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  pillText: { color: palette.white, fontWeight: font.weight.heavy, fontSize: font.size.base },
});
