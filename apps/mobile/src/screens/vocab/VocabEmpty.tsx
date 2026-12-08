import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useT } from '@lid/core/i18n';
import { font, radii, space } from '@lid/tokens/theme';
import type { TabParamList } from '../../navigation';
import { useTheme } from '../../theme';
import { Button, Card } from '../../ui';

/** Empty dictionary: teaches the long-press gesture that fills it (same as the web's .vocab-empty). */
export function VocabEmpty() {
  const s = useT();
  const t = useTheme();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList>>();
  const reduced = useReducedMotion();
  const press = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    press.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 700, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 500 }),
        withTiming(0, { duration: 600, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
    );
  }, [press, reduced]);

  const finger = useAnimatedStyle(() => ({
    transform: [{ translateY: 6 - press.value * 6 }, { scale: 1 - press.value * 0.1 }],
  }));
  const word = useAnimatedStyle(() => ({ opacity: 0.55 + press.value * 0.45 }));

  return (
    <Card style={styles.card}>
      <View style={styles.demo} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.Text style={[styles.word, { color: t.text, backgroundColor: `${t.blue}2e` }, word]}>Wahl</Animated.Text>
        <Animated.Text style={[styles.finger, finger]}>👆</Animated.Text>
      </View>
      <Text style={[styles.title, { color: t.text }]}>{s.vocabEmptyTitle}</Text>
      <Text style={[styles.body, { color: t.muted }]}>{s.vocabEmpty}</Text>
      <Button title={s.vocabEmptyAction} onPress={() => navigation.navigate('Questions')} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: space.ml },
  demo: { alignItems: 'center', paddingTop: space.ml, paddingBottom: space.xxl },
  word: { fontSize: 26, fontWeight: font.weight.heavy, paddingHorizontal: space.md, borderRadius: radii.sm, overflow: 'hidden' },
  finger: { position: 'absolute', bottom: -4, fontSize: 26 },
  title: { fontSize: font.size.lg, fontWeight: font.weight.heavy, textAlign: 'center' },
  body: { fontSize: font.size.base, lineHeight: font.size.base * font.lineHeight, textAlign: 'center', marginBottom: space.sm },
});
