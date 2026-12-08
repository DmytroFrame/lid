import { memo, useCallback, useEffect, useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';
import { useFocusEffect, useNavigation, type CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { DAILY_GOAL, STATES } from '@lid/shared/constants';
import { useT } from '@lid/core/i18n';
import { isMastered } from '@lid/core/learn';
import { platform } from '@lid/core/platform';
import { poolFor, useQuestions } from '@lid/core/questions';
import { activeCards, activeProfile, activeProgress, useStore } from '@lid/core/store';
import { accuracy, displayStats, refreshStats } from '@lid/core/sync';
import { buttonColors, font, radii, space } from '@lid/tokens/theme';
import type { RootStackParamList, TabParamList } from '../../navigation';
import { haptic } from '../../lib/haptics';
import { STATE_ARMS } from '../../data/states';
import { useTheme } from '../../theme';
import { Avatar, Card, Screen, Txt } from '../../ui';
import { useDir } from '../profile/dir';
import { PushPrompt } from './PushPrompt';

type Nav = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export function HomeScreen() {
  const t = useT();
  const th = useTheme();
  const dir = useDir();
  const navigation = useNavigation<Nav>();
  const profile = useStore(activeProfile);
  const progress = useStore(activeProgress);
  const cards = useStore(activeCards);
  const state = useStore((s) => s.settings.state);
  const stats = useStore(displayStats);
  const all = useQuestions();

  const { poolSize, mastered, mistakes, dueCards } = useMemo(() => {
    const pool = all ? poolFor(all, state) : [];
    const now = Date.now();
    let m = 0;
    let w = 0;
    let due = 0;
    for (const q of pool) {
      const p = progress[q.id];
      if (isMastered(p)) m++;
      else if (p?.w) w++;
      if (cards[q.id] && cards[q.id].due <= now) due++;
    }
    return { poolSize: pool.length, mastered: m, mistakes: w, dueCards: due };
  }, [all, state, progress, cards]);
  const goalPct = Math.min(1, stats.todayCount / DAILY_GOAL);

  // The web remounts Home on every visit; tabs stay mounted here, so refresh whenever it gets focus.
  useFocusEffect(
    useCallback(() => {
      void refreshStats();
    }, []),
  );

  if (!profile) return null;

  return (
    <Screen>
      <View style={[styles.topbar, dir.row]}>
        <Pressable
          onPress={() => navigation.navigate('Profile')}
          accessibilityRole="button"
          accessibilityLabel={t.profile}
          hitSlop={6}
        >
          <Avatar emoji={profile.emoji} color={profile.color} size={36} />
        </Pressable>
        <View style={[styles.stateBox, dir.row]}>
          {state && STATE_ARMS[state] && (
            <Image source={STATE_ARMS[state]} style={styles.arms} resizeMode="contain" accessibilityIgnoresInvertColors />
          )}
          <Text style={[styles.stateChip, { color: th.muted }, dir.text]} numberOfLines={1}>
            {state ? STATES[state] : ''}
          </Text>
        </View>
        <Text
          style={[styles.streak, { color: stats.streak > 0 ? th.orange : th.muted }]}
          accessibilityLabel={`${stats.streak} ${t.dayStreak}`}
        >
          <Text style={stats.streak > 0 ? null : styles.off}>🔥</Text> {stats.streak}
        </Text>
      </View>

      <Card style={[styles.goalCard, dir.row]}>
        <Ring pct={goalPct} />
        <View style={styles.flex}>
          <Txt style={[styles.goalTitle, dir.text]}>{t.dailyGoal}</Txt>
          <Txt style={[styles.goalCount, dir.text]}>
            {Math.min(stats.todayCount, DAILY_GOAL)} / {DAILY_GOAL}
          </Txt>
          <Txt variant="small" style={dir.text}>
            🔥 {stats.streak} {t.dayStreak}
          </Txt>
        </View>
      </Card>

      {/* Offered once the learner has started, not on the first screen they ever see. */}
      <PushPrompt show={stats.streak > 0 || Object.keys(progress).length >= 10} />

      {stats.role === 'teacher' && (
        <BigAction
          variant="teach"
          icon="🎤"
          title={t.teach}
          hint={t.teachHint}
          onPress={() => navigation.navigate('Teach')}
        />
      )}
      <BigAction
        variant="primary"
        icon="🎯"
        title={t.learn}
        hint={t.learnHint}
        onPress={() => navigation.navigate('Practice', { mode: 'lesson' })}
      />
      <BigAction
        variant="purple"
        icon="🃏"
        title={dueCards > 0 ? `${t.flashcards} · ${dueCards}` : t.flashcards}
        hint={t.flashcardsHint}
        onPress={() => navigation.navigate('Flashcards', {})}
      />
      <BigAction
        variant="blue"
        icon="📝"
        title={t.exam}
        hint={t.examHint}
        onPress={() => navigation.navigate('Practice', { mode: 'exam' })}
      />
      {mistakes > 0 && (
        <BigAction
          variant="danger"
          icon="🔁"
          title={`${t.mistakes} · ${mistakes}`}
          hint={t.mistakesHint}
          onPress={() => navigation.navigate('Practice', { mode: 'mistakes' })}
        />
      )}

      <Card style={[styles.statsRow, dir.row]}>
        <Stat value={`${mastered}/${poolSize || 310}`} label={t.mastered} />
        <Stat value={stats.total} label={t.answered} />
        <Stat value={accuracy(stats.total, stats.wrong)} label={t.accuracy} />
      </Card>

      {stats.pending > 0 && !platform().isOnline() && (
        <Txt variant="small" style={styles.center}>
          {t.offline}
        </Txt>
      )}
    </Screen>
  );
}

/** The web's .big-action: a large 3D tile with an icon, a bold title and a hint line. */
const BigAction = memo(function BigAction({
  variant,
  icon,
  title,
  hint,
  onPress,
}: {
  variant: keyof typeof buttonColors;
  icon: string;
  title: string;
  hint: string;
  onPress: () => void;
}) {
  const dir = useDir();
  const c = buttonColors[variant];
  return (
    <Pressable
      onPress={() => {
        haptic('tap');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      style={({ pressed }) => [
        styles.big,
        dir.row,
        {
          backgroundColor: c.bg,
          borderColor: c.border,
          borderBottomWidth: pressed ? 2 : 5,
          transform: [{ translateY: pressed ? 3 : 0 }],
        },
      ]}
    >
      <Text style={styles.bigIcon}>{icon}</Text>
      <View style={styles.flex}>
        <Text style={[styles.bigTitle, { color: c.text }, dir.text]}>{title}</Text>
        <Text style={[styles.bigHint, { color: c.text }, dir.text]}>{hint}</Text>
      </View>
    </Pressable>
  );
});

const Stat = memo(function Stat({ value, label }: { value: string | number; label: string }) {
  const th = useTheme();
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: th.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: th.muted }]}>{label}</Text>
    </View>
  );
});

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const R = 30;
const C = 2 * Math.PI * R;

/** Daily goal ring; the gold arc grows like the web's stroke-dashoffset transition. */
const Ring = memo(function Ring({ pct }: { pct: number }) {
  const th = useTheme();
  const progress = useSharedValue(pct);
  useEffect(() => {
    progress.value = withTiming(pct, { duration: 600 });
  }, [pct, progress]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - progress.value) }));
  return (
    <View style={styles.ring}>
      <Svg width={76} height={76} viewBox="0 0 76 76">
        <G rotation={-90} origin="38, 38">
          <Circle cx={38} cy={38} r={R} stroke={th.border} strokeWidth={8} fill="none" />
          <AnimatedCircle
            cx={38}
            cy={38}
            r={R}
            stroke={th.gold}
            strokeWidth={8}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={C}
            animatedProps={animatedProps}
          />
        </G>
      </Svg>
      <Text style={styles.ringEmoji}>{pct >= 1 ? '✅' : '⚡️'}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  topbar: { alignItems: 'center', gap: space.ml },
  stateBox: { flex: 1, alignItems: 'center', gap: space.sm },
  arms: { width: 18, height: 18 },
  stateChip: { flexShrink: 1, fontWeight: font.weight.bold, fontSize: font.size.md },
  streak: { fontWeight: font.weight.black, fontSize: font.size.xl },
  off: { opacity: 0.4 },
  goalCard: { alignItems: 'center', gap: space.xl },
  goalTitle: { fontWeight: font.weight.heavy },
  goalCount: { fontSize: 25.6, lineHeight: 32, fontWeight: font.weight.black },
  big: { alignItems: 'center', gap: 14, padding: space.xl, borderRadius: radii.xl },
  bigIcon: { fontSize: 32 },
  bigTitle: { fontSize: font.size.xl, fontWeight: font.weight.heavy },
  bigHint: { fontSize: font.size.sm, opacity: 0.9 },
  statsRow: { justifyContent: 'space-around' },
  stat: { flex: 1, alignItems: 'center', gap: space.xxs },
  statValue: { fontSize: 20.8, fontWeight: font.weight.heavy },
  statLabel: { fontSize: font.size.xs, fontWeight: font.weight.bold, textAlign: 'center' },
  ring: { width: 76, height: 76, alignItems: 'center', justifyContent: 'center' },
  ringEmoji: { position: 'absolute', fontSize: 20 },
});
