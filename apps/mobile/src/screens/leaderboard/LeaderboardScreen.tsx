import { memo, useCallback, useEffect, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { LEADERBOARD_MIN_ANSWERS } from '@lid/shared/constants';
import type { LeaderRow } from '@lid/core/api';
import { fmt, useT } from '@lid/core/i18n';
import { useLeaderboard } from '@lid/core/queries';
import { useStore } from '@lid/core/store';
import { font, radii, space, tabBar } from '@lid/tokens/theme';
import { useTheme } from '../../theme';
import { Avatar, Segmented } from '../../ui';
import { useTabBarInset } from '../../ui/TabBar';
import { useDir } from '../profile/dir';

const MEDALS = ['🥇', '🥈', '🥉'];
// color-mix(in srgb, var(--blue) 12%, transparent)
const ME_BG = 'rgba(28, 176, 246, 0.12)';

export function LeaderboardScreen() {
  const s = useT();
  const t = useTheme();
  const me = useStore((st) => st.activeId);
  const [period, setPeriod] = useState<'week' | 'all'>('week');
  const { data, isError: error, refetch } = useLeaderboard(period);
  const [refreshing, setRefreshing] = useState(false);
  const dir = useDir();
  const { bottom } = useSafeAreaInsets();
  const barInset = useTabBarInset();

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    refetch().finally(() => setRefreshing(false));
  }, [refetch]);

  const renderItem = useCallback(
    ({ item, index }: { item: LeaderRow; index: number }) => <Row row={item} rank={index + 1} isMe={item.id === me} />,
    [me],
  );

  const meInTop = data?.top.some((r) => r.id === me);
  const meBox = !!data?.me && !meInTop;
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: t.bg }]} edges={['top']}>
      <FlashList
        data={data?.top ?? []}
        keyExtractor={(r) => r.id}
        renderItem={renderItem}
        extraData={me}
        contentContainerStyle={{ ...styles.list, paddingBottom: space.xl + (meBox ? 0 : barInset) }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.brand} colors={[t.brand]} />}
        ListHeaderComponent={
          <View style={styles.head}>
            <Text style={[styles.title, dir.text, { color: t.text }]}>🏆 {s.leaderboard}</Text>
            <Segmented
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'week', label: s.week },
                { value: 'all', label: s.allTime },
              ]}
            />
            <Text style={[styles.small, dir.text, { color: t.muted }]}>{fmt(s.leaderboardRule, { n: LEADERBOARD_MIN_ANSWERS })}</Text>
            {error && <Text style={[styles.center, { color: t.muted }]}>{s.offline}</Text>}
            {!data && !error && <SkeletonRows count={8} />}
          </View>
        }
        ListFooterComponent={
          data && !data.me ? <Text style={[styles.small, styles.center, { color: t.muted }]}>{fmt(s.needMore, { n: data.min })}</Text> : null
        }
      />
      {/* Own position below the top list stays visible (web: sticky .lb-me above the tab bar). */}
      {meBox && data?.me && (
        <View
          style={[
            styles.meBox,
            { backgroundColor: t.bg, borderColor: t.blue },
            // Just above the floating tab bar (web: .lb-me bottom = tab bar + 8).
            barInset > 0 && { marginBottom: bottom + tabBar.bottom + tabBar.height + space.md },
          ]}
        >
          {data.me.rank ? (
            <Row row={data.me} rank={data.me.rank} isMe />
          ) : (
            <Text style={[styles.small, styles.center, styles.mePad, { color: t.muted }]}>
              {fmt(s.needMore, { n: data.min - data.me.total })}
            </Text>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

const Row = memo(function Row({ row, rank, isMe }: { row: LeaderRow; rank: number; isMe: boolean }) {
  const s = useT();
  const t = useTheme();
  const dir = useDir();
  return (
    <View style={[styles.row, dir.row, isMe && { backgroundColor: ME_BG }]}>
      <Text style={[styles.rank, { color: t.muted }]}>{MEDALS[rank - 1] ?? rank}</Text>
      <Avatar emoji={row.emoji} color={row.color} size={40} />
      <View style={styles.name}>
        <Text style={[styles.nameText, dir.text, { color: t.text }]} numberOfLines={1}>
          {row.name}
          {isMe && <Text style={{ color: t.blue }}> · {s.you}</Text>}
        </Text>
        <Text style={[styles.small, dir.text, { color: t.muted }]} numberOfLines={1}>
          {row.total} {s.answered.toLowerCase()} {row.streak > 0 ? `· 🔥${row.streak}` : ''}
        </Text>
      </View>
      <View style={[styles.score, dir.rtl && styles.scoreRtl]}>
        <Text style={[styles.scoreText, { color: t.text }]}>{(100 - row.per100).toFixed(1)}%</Text>
        <Text style={[styles.scoreLabel, { color: t.muted }]}>{s.accuracy}</Text>
      </View>
    </View>
  );
});

/** Placeholder rows while the ranking loads (web SkeletonRows), pulsing on the UI thread. */
function SkeletonRows({ count }: { count: number }) {
  const t = useTheme();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    opacity.value = withRepeat(withTiming(0.45, { duration: 700 }), -1, true);
    return () => cancelAnimation(opacity);
  }, [reduced, opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const dir = useDir();
  return (
    <Animated.View style={pulse} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.skRow, dir.row]}>
          <View style={[styles.skCircle, { backgroundColor: t.surface2 }]} />
          <View style={[styles.skLines, dir.rtl && styles.skLinesRtl]}>
            <View style={[styles.skLine, { width: `${60 + ((i * 17) % 30)}%`, backgroundColor: t.surface2 }]} />
            <View style={[styles.skLine, styles.skShort, { backgroundColor: t.surface2 }]} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  list: { paddingHorizontal: space.screen, paddingBottom: space.xl },
  head: { gap: space.lg, paddingTop: space.screen, paddingBottom: space.md },
  title: { fontSize: font.size.h2, fontWeight: font.weight.heavy },
  small: { fontSize: font.size.sm, lineHeight: font.size.sm * font.lineHeight },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.ml, paddingHorizontal: space.md, borderRadius: radii.lg },
  rank: { width: 28, textAlign: 'center', fontWeight: font.weight.black, fontSize: font.size.lg },
  name: { flex: 1, minWidth: 0 },
  nameText: { fontWeight: font.weight.bold, fontSize: font.size.base },
  score: { alignItems: 'flex-end' },
  scoreRtl: { alignItems: 'flex-start' },
  scoreText: { fontSize: font.size.lg, fontWeight: font.weight.bold },
  scoreLabel: { fontSize: font.size.xxs },
  meBox: { marginHorizontal: space.screen, marginBottom: space.md, borderWidth: 2, borderRadius: radii.card },
  mePad: { padding: space.lg },
  skRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.ml, paddingHorizontal: space.md },
  skCircle: { width: 40, height: 40, borderRadius: 20 },
  skLines: { flex: 1, gap: space.md },
  skLinesRtl: { alignItems: 'flex-end' },
  skLine: { height: 12, borderRadius: 6 },
  skShort: { width: '35%' },
});
