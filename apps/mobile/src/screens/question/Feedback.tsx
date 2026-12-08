import { memo, useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { burstColors } from '@lid/tokens/theme';

const PARTICLES = Array.from({ length: 14 }, (_, i) => {
  const angle = (((360 / 14) * i + (i % 2 ? 8 : -8)) * Math.PI) / 180;
  const distance = 46 + (i % 3) * 14;
  return { dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance, color: burstColors[i % burstColors.length] };
});

/** A small confetti burst from the centre of its parent (web: components/feedback/Burst). Runs on the UI thread. */
export const Burst = memo(function Burst() {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) });
  }, [p]);
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={styles.burst}>
      {PARTICLES.map((x, i) => (
        <Particle key={i} p={p} dx={x.dx} dy={x.dy} color={x.color} />
      ))}
    </View>
  );
});

function Particle({ p, dx, dy, color }: { p: SharedValue<number>; dx: number; dy: number; color: string }) {
  const style = useAnimatedStyle(() => ({
    opacity: 1 - p.value,
    transform: [{ translateX: dx * p.value }, { translateY: dy * p.value }, { scale: 1 - 0.6 * p.value }],
  }));
  return <Animated.View style={[styles.particle, { backgroundColor: color }, style]} />;
}

export type Jolt = 'pop' | 'shake' | null;

/** Wraps an answer: a springy pop when it is the right one, a shake when it was the wrong pick. */
export function Jolted({ kind, style, children }: { kind: Jolt; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  useEffect(() => {
    if (kind === 'pop') {
      scale.value = withSequence(withTiming(1.045, { duration: 180 }), withTiming(1, { duration: 270 }));
    } else if (kind === 'shake') {
      const d = { duration: 84 };
      x.value = withSequence(
        withTiming(-7, d),
        withTiming(6, d),
        withTiming(-4, d),
        withTiming(2, d),
        withTiming(0, d),
      );
    }
  }, [kind, scale, x]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scale: scale.value }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  burst: { position: 'absolute', left: '50%', top: '50%', width: 0, height: 0 },
  particle: { position: 'absolute', width: 8, height: 8, marginLeft: -4, marginTop: -4, borderRadius: 2 },
});
