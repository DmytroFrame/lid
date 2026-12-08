import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { useNavigation } from '@react-navigation/native';
import { fmt, useT } from '@lid/core/i18n';
import { liveSend, useLive } from '@lid/core/live';
import { questionNumber, useQuestions, type Question } from '@lid/core/questions';
import { useStore } from '@lid/core/store';
import { font, layout, radii, space } from '@lid/tokens/theme';
import { useTheme } from '../../theme';
import { Button, Loader } from '../../ui';
import { QuestionBadge, QuestionImage } from './QuestionParts';
import { VoteBars } from './VoteBars';

const ask = (qid: string) => liveSend({ t: 'ask', qid });

/** The teacher's console for a live test. Students follow on their phones (see LiveOverlay). */
export function TeachScreen() {
  const s = useT();
  const t = useTheme();
  const navigation = useNavigation();
  const { state, connected, error } = useLive();
  const all = useQuestions();

  // Only teachers may be here (web: <Redirect to="/" />).
  const forbidden = !!state && !state.canTeach;
  useEffect(() => {
    if (forbidden && navigation.canGoBack()) navigation.goBack();
  }, [forbidden, navigation]);

  const leave = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs'));

  if (!connected || !state || !all || forbidden) {
    return (
      <SafeAreaView style={[styles.fill, { backgroundColor: t.bg }]}>
        <Loader />
      </SafeAreaView>
    );
  }

  const confirmStart = () =>
    Alert.alert(
      `📣 ${s.confirmLiveTitle}`,
      // The teacher is connected too, so the others are online - 1.
      fmt(s.confirmLiveText, { n: Math.max(0, state.online - 1) }),
      [
        { text: s.cancel, style: 'cancel' },
        { text: s.confirmStart, onPress: () => liveSend({ t: 'start' }) },
      ],
    );

  const q = state.qid ? all.find((x) => x.id === state.qid) : undefined;
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: t.bg }]} edges={['top', 'bottom']}>
      <View style={[styles.head, { borderBottomColor: t.border }]}>
        <Text style={[styles.title, { color: t.text }]}>🎤 {s.liveTest}</Text>
        <Text style={[styles.small, { color: t.muted }]}>
          👥 {state.online} {s.online}
        </Text>
        {/* In the header, not below the question list: it must stay reachable at any time. */}
        <View style={styles.end}>
          {state.phase !== 'idle' ? (
            <Button title={s.endLive} variant="danger" block={false} onPress={() => liveSend({ t: 'end' })} style={styles.endBtn} />
          ) : (
            <Pressable onPress={leave} accessibilityRole="button" accessibilityLabel={s.backHome} hitSlop={12}>
              <Text style={[styles.close, { color: t.muted }]}>✕</Text>
            </Pressable>
          )}
        </View>
      </View>
      {error === 'busy' && <Text style={[styles.error, { color: t.red }]}>{s.liveBusy}</Text>}

      {state.phase === 'idle' && (
        <View style={styles.idle}>
          <Text style={[styles.body, { color: t.muted }]}>{s.teachHint}</Text>
          <Button title={`▶ ${s.startLive}`} onPress={confirmStart} />
        </View>
      )}

      {state.phase === 'waiting' && <QuestionPicker all={all} onPick={ask} />}

      {q && (state.phase === 'question' || state.phase === 'results') && state.counts && (
        <ScrollView contentContainerStyle={styles.round}>
          <QuestionBadge q={q} />
          <Text style={[styles.qText, { color: t.text }]}>{q.q}</Text>
          <QuestionImage q={q} />
          <Text style={[styles.small, { color: t.muted }]}>
            ✋ {state.answered} / {state.online} {s.voted}
          </Text>
          <VoteBars
            q={q}
            counts={state.counts}
            correct={state.phase === 'results' ? state.correct : null}
            voters={state.phase === 'results' ? state.voters : null}
          />
          {state.phase === 'question' ? (
            <Button title={s.endVoting} onPress={() => liveSend({ t: 'close' })} />
          ) : (
            <Button title={`${s.nextQuestion} →`} onPress={() => liveSend({ t: 'next' })} />
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function QuestionPicker({ all, onPick }: { all: Question[]; onPick: (qid: string) => void }) {
  const s = useT();
  const t = useTheme();
  const numbering = useStore((st) => st.settings.numbering);
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const visible = useMemo(
    () =>
      all.filter(
        (x) => !q || (/^\d+$/.test(q) ? questionNumber(x, numbering) === q : x.q.toLowerCase().includes(q) || x.id.toLowerCase() === q),
      ),
    [all, q, numbering],
  );
  const renderItem = useCallback(({ item }: { item: Question }) => <PickRow q={item} onPick={onPick} />, [onPick]);

  return (
    <FlashList
      data={visible}
      keyExtractor={(x) => x.id}
      renderItem={renderItem}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <View style={styles.pickHead}>
          <Text style={[styles.body, { color: t.muted }]}>⏳ {s.waitingTeacher}</Text>
          <TextInput
            style={[styles.input, { borderColor: t.border, backgroundColor: t.surface2, color: t.text }]}
            placeholder={s.search}
            placeholderTextColor={t.muted}
            value={query}
            onChangeText={setQuery}
            autoFocus
            autoCorrect={false}
            clearButtonMode="while-editing"
            returnKeyType="search"
          />
          <Text style={[styles.h3, { color: t.text }]}>{s.chooseQuestion}</Text>
        </View>
      }
    />
  );
}

const PickRow = memo(function PickRow({ q, onPick }: { q: Question; onPick: (qid: string) => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => onPick(q.id)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.pickRow, { borderBottomColor: t.border }, pressed && { backgroundColor: t.surface2 }]}
    >
      <QuestionBadge q={q} />
      <Text style={[styles.pickText, { color: t.text }]}>{q.q}</Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.ml,
    paddingHorizontal: space.screen,
    paddingVertical: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: font.size.h2, fontWeight: font.weight.heavy },
  small: { fontSize: font.size.sm },
  end: { marginStart: 'auto' },
  endBtn: { minHeight: 40, paddingVertical: space.sm, paddingHorizontal: space.lg },
  close: { fontSize: 22, paddingHorizontal: space.md },
  error: { fontWeight: font.weight.bold, paddingHorizontal: space.screen, paddingTop: space.md },
  idle: { paddingVertical: 40, paddingHorizontal: space.screen, gap: space.xl, alignItems: 'stretch' },
  body: { fontSize: font.size.base, lineHeight: font.size.base * font.lineHeight, textAlign: 'center' },
  round: { padding: space.screen, gap: space.md, maxWidth: layout.maxWidth, width: '100%', alignSelf: 'center' },
  qText: { fontSize: font.size.base * 1.05, fontWeight: font.weight.bold, marginVertical: space.md },
  list: { paddingHorizontal: space.screen, paddingBottom: space.xxl },
  pickHead: { gap: space.lg, paddingTop: space.lg, paddingBottom: space.sm },
  input: { borderWidth: 2, borderRadius: radii.lg, paddingHorizontal: 14, paddingVertical: space.lg, fontSize: font.size.base },
  h3: { fontSize: font.size.lg, fontWeight: font.weight.heavy },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.ml,
    paddingVertical: space.lg,
    paddingHorizontal: space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pickText: { flex: 1, fontWeight: font.weight.semibold, fontSize: font.size.base },
});
