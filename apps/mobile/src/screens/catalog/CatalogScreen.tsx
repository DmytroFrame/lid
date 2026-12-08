import {
  createContext,
  memo,
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList, useRecyclingState, type FlashListRef, type ListRenderItem } from '@shopify/flash-list';
import { useNavigation } from '@react-navigation/native';
import { STATES } from '@lid/shared/constants';
import { AREAS, STATE_TOPIC_ID, topicsFor, type Area } from '@lid/shared/topics';
import { catalogSession, useCatalogCollapsed, type CatalogArea } from '@lid/core/catalogView';
import { useT } from '@lid/core/i18n';
import { isMastered } from '@lid/core/learn';
import { answerOrder, poolFor, questionNumber, useQuestions, type Question } from '@lid/core/questions';
import { activeProgress, useStore, type Numbering, type QProgress } from '@lid/core/store';
import { recordAnswer } from '@lid/core/sync';
import { areaColors, font, layout, radii, space } from '@lid/tokens/theme';
import { Button, Chip, Loader, ProgressBar } from '../../ui';
import { haptic } from '../../lib/haptics';
import {
  Burst,
  Explanation,
  Jolted,
  LETTERS,
  MemoryHint,
  QuestionBadge,
  QuestionImage,
  TranslatableText,
  TrLine,
  WordPopoverProvider,
  themedStyles,
  type Jolt,
} from '../question';

type Section = { id: string; area: Area | 'land'; name: string; questions: Question[] };
type Item =
  | { type: 'area'; key: string; title: string }
  | { type: 'topic'; key: string; id: string; name: string; color: string; known: number; total: number; open: boolean }
  | { type: 'q'; key: string; q: Question; p?: QProgress; reveal: boolean; numbering: Numbering };

/** Per-row UI state that must outlive FlashList recycling (the web keeps every row mounted). */
type RowState = { picked: number | null; showTr: boolean; peeked: boolean };
const RowStates = createContext(new Map<string, RowState>());

export function CatalogScreen() {
  return (
    <WordPopoverProvider>
      <Catalog />
    </WordPopoverProvider>
  );
}

/** All questions grouped by topic; answers can be tapped right in the list. */
function Catalog() {
  const t = useT();
  const s = useStyles();
  const navigation = useNavigation();
  const all = useQuestions();
  const state = useStore((st) => st.settings.state);
  const progress = useStore(activeProgress);
  const numbering = useStore((st) => st.settings.numbering);
  // Search, filter and scroll come back while the app stays open; open/closed sections are a setting.
  const [query, setQuery] = useState(catalogSession.query);
  const [area, setArea] = useState<CatalogArea>(catalogSession.area);
  const [reveal, setReveal] = useState(catalogSession.reveal);
  const [collapsed, toggle] = useCatalogCollapsed();
  const listRef = useRef<FlashListRef<Item>>(null);
  useEffect(() => {
    Object.assign(catalogSession, { query, area, reveal });
  }, [query, area, reveal]);
  const q = useDeferredValue(query.trim().toLowerCase());
  const rowStates = useRef(new Map<string, RowState>()).current;

  const sections = useMemo<Section[]>(() => {
    if (!all) return [];
    const pool = poolFor(all, state);
    // Topics and their question numbers follow the edition the learner's materials use.
    const byNumber = new Map(pool.filter((x) => !x.st).map((x) => [questionNumber(x, numbering), x]));
    const list: Section[] = topicsFor(numbering).map((topic) => ({
      id: topic.id,
      area: topic.area,
      name: topic.name,
      questions: topic.ids.map((n) => byNumber.get(String(n))!).filter(Boolean),
    }));
    if (state) {
      list.push({ id: STATE_TOPIC_ID, area: 'land', name: STATES[state], questions: pool.filter((x) => x.st) });
    }
    return list;
  }, [all, state, numbering]);

  const visible = useMemo(() => {
    const matches = (x: Question) =>
      !q ||
      // A plain number searches by question number (in the chosen numbering), not by text.
      (/^\d+$/.test(q)
        ? questionNumber(x, numbering) === q
        : x.q.toLowerCase().includes(q) || x.a.some((a) => a.toLowerCase().includes(q)));
    return sections
      .filter((sec) => area === 'all' || sec.area === area)
      .map((sec) => ({ ...sec, questions: sec.questions.filter(matches) }))
      .filter((sec) => sec.questions.length);
  }, [sections, area, q, numbering]);
  // A few questions sit in two topics on the 2013 sheet; count them once.
  const total = useMemo(() => new Set(visible.flatMap((sec) => sec.questions.map((x) => x.id))).size, [visible]);

  // Section headers and question rows flattened into one list for FlashList.
  const items = useMemo(() => {
    const out: Item[] = [];
    visible.forEach((sec, i) => {
      if (i === 0 || visible[i - 1].area !== sec.area) {
        const title = sec.area === 'land' ? t.stateQuestions : AREAS[sec.area].name;
        out.push({ type: 'area', key: `area:${sec.area}`, title });
      }
      const open = !collapsed[sec.id] || !!q;
      const known = sec.questions.filter((x) => progress[x.id]?.lastOk).length;
      const color = sec.area === 'land' ? areaColors.land : AREAS[sec.area].color;
      const total = sec.questions.length;
      out.push({ type: 'topic', key: `topic:${sec.id}`, id: sec.id, name: sec.name, color, known, total, open });
      if (open) {
        for (const x of sec.questions) {
          out.push({ type: 'q', key: `${sec.id}:${x.id}`, q: x, p: progress[x.id], reveal, numbering });
        }
      }
    });
    return out;
  }, [visible, collapsed, q, progress, reveal, numbering, t]);

  const learn = useCallback(
    (id: string) => navigation.navigate('Practice', { mode: 'lesson', topic: id }),
    [navigation],
  );

  const renderItem = useCallback<ListRenderItem<Item>>(
    ({ item }) => {
      if (item.type === 'area') return <Text style={s.areaTitle}>{item.title}</Text>;
      if (item.type === 'topic') {
        return (
          <TopicHead
            id={item.id}
            name={item.name}
            color={item.color}
            known={item.known}
            total={item.total}
            open={item.open}
            onToggle={toggle}
            onLearn={learn}
          />
        );
      }
      return <QuickItem rowKey={item.key} q={item.q} p={item.p} reveal={item.reveal} numbering={item.numbering} />;
    },
    [s, toggle, learn],
  );

  // The screen can remount (profile switch, numbering change): go back to where the learner was.
  const restored = useRef(false);
  const restoreScroll = useCallback(() => {
    if (restored.current) return;
    restored.current = true;
    if (catalogSession.offset > 0) listRef.current?.scrollToOffset({ offset: catalogSession.offset, animated: false });
  }, []);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    catalogSession.offset = e.nativeEvent.contentOffset.y;
  }, []);

  if (!all) return <Loader />;

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <View style={s.head}>
        <View style={s.searchRow}>
          <TextInput
            style={s.input}
            placeholder={t.search}
            placeholderTextColor={s.placeholder.color}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
            returnKeyType="search"
          />
          <Button
            title={reveal ? '🙈' : '👁️'}
            accessibilityLabel={reveal ? t.hideAnswers : t.showAnswers}
            variant={reveal ? 'primary' : 'ghost'}
            block={false}
            style={s.iconBtn}
            textStyle={s.iconBtnText}
            onPress={() => setReveal((v) => !v)}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.chips}
          keyboardShouldPersistTaps="handled"
        >
          <Chip label={`${t.all} · ${total}`} on={area === 'all'} onPress={() => setArea('all')} />
          {(Object.keys(AREAS) as Area[]).map((a) => (
            <Chip key={a} label={AREAS[a].name} dot={AREAS[a].color} on={area === a} onPress={() => setArea(a)} />
          ))}
          {state && (
            <Chip
              label={`${t.stateQuestions}: ${STATES[state]}`}
              on={area === 'land'}
              onPress={() => setArea('land')}
            />
          )}
        </ScrollView>
      </View>

      <RowStates.Provider value={rowStates}>
        <FlashList
          data={items}
          renderItem={renderItem}
          keyExtractor={keyOf}
          getItemType={typeOf}
          contentContainerStyle={s.list}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          ref={listRef}
          onScroll={onScroll}
          scrollEventThrottle={100}
          onLoad={restoreScroll}
        />
      </RowStates.Provider>
    </SafeAreaView>
  );
}

const keyOf = (item: Item) => item.key;
const typeOf = (item: Item) => item.type;

const TopicHead = memo(function TopicHead({
  id,
  name,
  color,
  known,
  total,
  open,
  onToggle,
  onLearn,
}: {
  id: string;
  name: string;
  color: string;
  known: number;
  total: number;
  open: boolean;
  onToggle: (id: string) => void;
  onLearn: (id: string) => void;
}) {
  const t = useT();
  const s = useStyles();
  return (
    <View style={s.topic}>
      <Pressable
        style={s.topicHead}
        onPress={() => onToggle(id)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <Text style={s.caret}>{open ? '▾' : '▸'}</Text>
        <View style={[s.topicNameBox, { borderStartColor: color }]}>
          <Text style={s.topicName}>{name}</Text>
        </View>
        <Text style={s.topicCount}>
          {known}/{total}
        </Text>
      </Pressable>
      <ProgressBar value={known / total} color={color} height={6} />
      {open && (
        <Pressable onPress={() => onLearn(id)} accessibilityRole="link" hitSlop={8} style={s.learn}>
          <Text style={s.learnText}>🎯 {t.learnTopic}</Text>
        </Pressable>
      )}
    </View>
  );
});

const QuickItem = memo(function QuickItem({
  rowKey,
  q,
  p,
  reveal,
  numbering,
}: {
  rowKey: string;
  q: Question;
  p?: QProgress;
  reveal: boolean;
  numbering: Numbering;
}) {
  const t = useT();
  const s = useStyles();
  const saved = useContext(RowStates);
  const [st, setSt] = useRecyclingState<RowState>(
    () => saved.get(rowKey) ?? { picked: null, showTr: false, peeked: reveal },
    [rowKey],
  );
  const update = useCallback(
    (patch: Partial<RowState>) =>
      setSt((cur) => {
        const next = { ...cur, ...patch };
        saved.set(rowKey, next);
        return next;
      }),
    [saved, rowKey, setSt],
  );
  const { picked, showTr } = st;
  // Once the correct answer has been shown (reveal toggle, previous attempt or translation with
  // explanation), further taps are practice only and are not recorded.
  const peeked = st.peeked || reveal;
  useEffect(() => {
    if (reveal && !st.peeked) update({ peeked: true });
  }, [reveal, st.peeked, update]);

  const translateAll = useCallback(() => update({ showTr: true }), [update]);
  const pick = useCallback(
    (i: number) => {
      if (!peeked) recordAnswer(q.id, i, i === q.s);
      update({ picked: i, peeked: true });
      haptic(i === q.s ? 'success' : 'error');
    },
    [peeked, q, update],
  );
  const answered = picked !== null;
  const status = p ? (isMastered(p) ? 'mastered' : p.lastOk ? 'ok' : 'bad') : 'new';

  return (
    <View style={[s.item, s[status]]}>
      <View style={s.meta}>
        <QuestionBadge q={q} />
        {p && (
          <Text style={s.small}>
            ✓{p.c} ✗{p.w}
          </Text>
        )}
      </View>
      <TranslatableText qid={q.id} text={q.q} onTranslateAll={translateAll} style={s.qText} />
      {showTr && <TrLine q={q} part="q" />}
      <QuestionImage q={q} />
      <View style={s.answers}>
        {answerOrder(q, numbering).map((i, pos) => {
          const right = (answered || reveal) && i === q.s;
          const wrong = !right && answered && i === picked;
          return (
            <QuickAnswer
              key={i}
              q={q}
              i={i}
              pos={pos}
              kind={right ? 'correct' : wrong ? 'wrong' : 'idle'}
              jolt={right && answered && picked === q.s ? 'pop' : wrong ? 'shake' : null}
              burst={answered && picked === q.s && i === q.s}
              disabled={answered || reveal}
              showTr={showTr}
              onPick={pick}
              onTranslateAll={translateAll}
            />
          );
        })}
      </View>
      <View style={s.tools}>
        {answered && <Chip label={`↻ ${t.tryAgain}`} onPress={() => update({ picked: null })} />}
        <Chip
          label={`🌐 ${showTr ? t.hideTranslation : t.showTranslation}`}
          on={showTr}
          onPress={() => update({ showTr: !showTr })}
        />
        {(answered || reveal) && <MemoryHint key={q.id} q={q} />}
      </View>
      {showTr && (answered || reveal) && <Explanation q={q} />}
    </View>
  );
});

const QuickAnswer = memo(function QuickAnswer({
  q,
  i,
  pos,
  kind,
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
  kind: 'idle' | 'correct' | 'wrong';
  jolt: Jolt;
  burst: boolean;
  disabled: boolean;
  showTr: boolean;
  onPick: (i: number) => void;
  onTranslateAll: () => void;
}) {
  const s = useStyles();
  const press = disabled ? undefined : () => onPick(i);
  return (
    <Jolted kind={jolt}>
      <Pressable
        onPress={press}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        style={[s.answer, kind !== 'idle' && s[kind]]}
      >
        <View style={[s.letter, kind === 'correct' && s.letterOk]}>
          <Text style={[s.letterText, kind === 'correct' && s.letterTextOk]}>{LETTERS[pos]}</Text>
        </View>
        <View style={s.flex}>
          <TranslatableText
            qid={q.id}
            text={q.a[i]}
            onTranslateAll={onTranslateAll}
            onPress={press}
            style={s.answerText}
          />
          {showTr && <TrLine q={q} part={i} />}
        </View>
        {burst && <Burst />}
      </Pressable>
    </Jolted>
  );
});

const useStyles = themedStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  flex: { flex: 1 },
  head: {
    paddingHorizontal: space.screen,
    paddingTop: space.md,
    paddingBottom: space.xs,
    backgroundColor: t.bg,
    width: '100%',
    maxWidth: layout.maxWidth,
    alignSelf: 'center',
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  input: {
    flex: 1,
    borderWidth: 2,
    borderColor: t.border,
    borderRadius: radii.lg,
    backgroundColor: t.surface2,
    color: t.text,
    paddingHorizontal: 14,
    paddingVertical: space.lg,
    fontSize: font.size.base,
  },
  placeholder: { color: t.muted },
  iconBtn: { minHeight: 48, paddingHorizontal: 14, paddingVertical: space.md },
  iconBtnText: { fontSize: font.size.base * 1.3 },
  chips: { gap: space.sm, paddingTop: space.ml, paddingBottom: space.xxs },
  list: { paddingHorizontal: space.screen, paddingBottom: space.xxxl },
  areaTitle: {
    marginTop: 26,
    marginBottom: space.xs,
    color: t.text,
    fontSize: font.size.base * 1.15,
    fontWeight: font.weight.heavy,
  },
  topic: { marginBottom: space.md },
  topicHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingTop: space.ml,
    paddingBottom: space.sm,
  },
  caret: { color: t.muted, width: 14, fontWeight: font.weight.heavy },
  topicNameBox: { flex: 1, borderStartWidth: 4, paddingStart: space.md },
  topicName: { color: t.text, fontWeight: font.weight.heavy, fontSize: font.size.base },
  topicCount: { color: t.muted, fontSize: font.size.base * 0.85 },
  learn: { alignSelf: 'flex-start', marginTop: space.ml, marginBottom: space.xxs },
  learnText: { fontWeight: font.weight.heavy, color: t.blue, fontSize: font.size.base * 0.9 },
  item: {
    borderWidth: 2,
    borderStartWidth: 6,
    borderColor: t.border,
    borderRadius: radii.card,
    padding: 14,
    marginVertical: space.lg / 2,
    backgroundColor: t.surface,
    gap: space.xs,
  },
  new: {},
  ok: { borderStartColor: t.green },
  mastered: { borderStartColor: t.gold },
  bad: { borderStartColor: t.red },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    marginBottom: space.xs,
  },
  small: { color: t.muted, fontSize: font.size.sm },
  qText: {
    color: t.text,
    fontWeight: font.weight.bold,
    fontSize: font.size.base * 1.05,
    lineHeight: font.size.base * 1.05 * 1.4,
  },
  answers: { gap: space.sm, marginVertical: space.md },
  answer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.ml,
    borderWidth: 2,
    borderColor: t.border,
    borderRadius: radii.md,
    backgroundColor: t.surface,
    paddingHorizontal: space.ml,
    paddingVertical: space.md,
  },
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
  letterOk: { backgroundColor: t.green, borderColor: t.green },
  letterText: { fontSize: font.size.base * 0.85, fontWeight: font.weight.heavy, color: t.muted },
  letterTextOk: { color: '#fff' },
  answerText: {
    color: t.text,
    fontWeight: font.weight.semibold,
    fontSize: font.size.base,
    lineHeight: font.size.base * 1.4,
  },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
}));
