import { Pressable, StyleSheet, Text } from 'react-native';
import { font, space } from '@lid/tokens/theme';
import { useTheme } from '../../theme';

/** The web's .btn-link: a quiet text button next to or under the main action. */
export function LinkButton({ title, onPress, danger }: { title: string; onPress: () => void; danger?: boolean }) {
  const th = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      hitSlop={6}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Text style={[styles.text, { color: danger ? th.red : th.blue }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'center', paddingVertical: space.lg, paddingHorizontal: space.md },
  text: { fontWeight: font.weight.heavy, fontSize: font.size.base, textAlign: 'center' },
  pressed: { opacity: 0.6 },
});
