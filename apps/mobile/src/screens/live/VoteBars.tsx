import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { LivePerson } from '@lid/shared/live';
import { answerOrder, type Question } from '@lid/core/questions';
import { useStore } from '@lid/core/store';
import { font, radii, space, type Theme } from '@lid/tokens/theme';
import { Avatar } from '../../ui';
import { useTheme } from '../../theme';
import { TrLine } from './QuestionParts';

const LETTERS = ['A', 'B', 'C', 'D'];

type Voter = LivePerson & { choice: number };

/** One progress bar per answer: share of votes, optionally the correct answer and who chose it. */
export function VoteBars({
  q,
  counts,
  correct,
  myVote,
  voters,
  showTr,
}: {
  q: Question;
  counts: number[];
  correct: number | null;
  myVote?: number | null;
  voters?: Voter[] | null;
  showTr?: boolean;
}) {
  const numbering = useStore((s) => s.settings.numbering);
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <View style={styles.bars}>
      {answerOrder(q, numbering).map((i, pos) => (
        <VoteBar
          key={i}
          q={q}
          index={i}
          letter={LETTERS[pos]}
          count={counts[i]}
          pct={total ? Math.round((counts[i] / total) * 100) : 0}
          isCorrect={correct === i}
          isWrong={myVote === i && correct !== null && correct !== i}
          mine={myVote === i}
          voters={voters ? voters.filter((v) => v.choice === i) : null}
          showTr={showTr}
        />
      ))}
    </View>
  );
}

const VoteBar = memo(function VoteBar({
  q,
  index,
  letter,
  count,
  pct,
  isCorrect,
  isWrong,
  mine,
  voters,
  showTr,
}: {
  q: Question;
  index: number;
  letter: string;
  count: number;
  pct: number;
  isCorrect: boolean;
  isWrong: boolean;
  mine: boolean;
  voters: Voter[] | null;
  showTr?: boolean;
}) {
  const t = useTheme();
  const c = colors(t);
  // The fill grows from 0 on mount and follows new counts, all on the UI thread.
  const width = useSharedValue(0);
  useEffect(() => {
    width.value = withTiming(pct, { duration: 400 });
  }, [pct, width]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${width.value}%` }));

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: t.surface, borderColor: isCorrect ? t.green : isWrong ? t.red : t.border },
        // The web draws an outer blue ring for the own vote; here it tints the border unless it is already green/red.
        mine && !isCorrect && !isWrong && { borderColor: c.mineBorder },
      ]}
    >
      <Animated.View style={[styles.fill, { backgroundColor: isCorrect ? c.fillCorrect : c.fill }, fillStyle]} />
      <View style={styles.content}>
        <View style={[styles.letter, { borderColor: t.border }]}>
          <Text style={[styles.letterText, { color: t.muted }]}>{letter}</Text>
        </View>
        <View style={styles.textCol}>
          <Text style={[styles.text, { color: t.text }]}>{q.a[index]}</Text>
          {showTr && <TrLine q={q} part={index} />}
        </View>
        <Text style={[styles.num, { color: t.text }]}>
          {count} · {pct}%
        </Text>
      </View>
      {voters && voters.length > 0 && (
        <View style={styles.voters}>
          {voters.map((v) => (
            <View key={v.id} style={[styles.voter, { backgroundColor: t.surface2 }]}>
              <Avatar emoji={v.emoji} color={v.color} size={22} />
              <Text style={[styles.voterName, { color: t.text }]}>{v.name}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
});

// color-mix(in srgb, var(--brand) 22%, transparent) etc. from the web CSS.
const colors = (t: Theme) => ({
  fill: hexAlpha(t.brand, 0.22),
  fillCorrect: hexAlpha(t.green, 0.3),
  mineBorder: hexAlpha(t.blue, 0.6),
});

function hexAlpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

const styles = StyleSheet.create({
  bars: { gap: space.ml, marginVertical: 14 },
  bar: { borderWidth: 2, borderRadius: radii.lg, overflow: 'hidden' },
  // `start` follows the layout direction, so the fill grows from the right in RTL (like the web's [dir='rtl']).
  fill: { position: 'absolute', top: 0, bottom: 0, start: 0 },
  content: { flexDirection: 'row', alignItems: 'center', gap: space.ml, paddingHorizontal: space.lg, paddingVertical: space.ml },
  letter: { width: 30, height: 30, borderRadius: radii.sm, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  letterText: { fontSize: font.size.sm, fontWeight: font.weight.heavy },
  textCol: { flex: 1 },
  text: { fontSize: font.size.base, fontWeight: font.weight.semibold },
  num: { fontWeight: font.weight.heavy, fontVariant: ['tabular-nums'] },
  voters: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.ml },
  voter: { flexDirection: 'row', alignItems: 'center', gap: space.xs, borderRadius: radii.pill, paddingVertical: 2, paddingStart: 2, paddingEnd: space.md },
  voterName: { fontSize: font.size.xs, fontWeight: font.weight.bold },
});
