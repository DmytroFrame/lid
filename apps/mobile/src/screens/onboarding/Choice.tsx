import { memo, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { STATES } from '@lid/shared/constants';
import { font, radii, space } from '@lid/tokens/theme';
import { STATE_ARMS } from '../../data/states';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme';
import { useDir } from '../profile/dir';

/** The web's .choice tile: 3D-bordered button in a two-column grid, blue when selected, ✓ when current. */
export const Choice = memo(function Choice({
  label,
  image,
  selected,
  check,
  onPress,
}: {
  label: string;
  /** Picture before the label (a state's coat of arms). */
  image?: ImageSourcePropType;
  selected?: boolean;
  check?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const dir = useDir();
  return (
    <Pressable
      onPress={() => {
        haptic('tap');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: selected || check }}
      style={({ pressed }) => [
        styles.choice,
        dir.row,
        {
          borderColor: selected ? t.blue : t.border,
          backgroundColor: selected ? t.blue + '1f' : t.surface,
          borderBottomWidth: pressed ? 2 : 4,
          transform: [{ translateY: pressed ? 2 : 0 }],
        },
      ]}
    >
      {image && <Image source={image} style={styles.image} resizeMode="contain" accessibilityIgnoresInvertColors />}
      <Text style={[styles.label, { color: t.text }, dir.text]} numberOfLines={2}>
        {label}
      </Text>
      {check && <Text style={[styles.check, { color: t.brand }]}>✓</Text>}
    </Pressable>
  );
});

/** Two-column grid of choices (.lang-grid / .state-grid). */
export function ChoiceGrid({ children }: { children: ReactNode[] }) {
  const dir = useDir();
  return (
    <View style={[styles.grid, dir.row]}>
      {children.map((child, i) => (
        <View key={i} style={styles.cell}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** Federal states in a two-column grid. */
export function StatePicker({ value, onChange }: { value: string | null; onChange: (code: string) => void }) {
  return (
    <ChoiceGrid>
      {Object.entries(STATES).map(([code, name]) => (
        <Choice key={code} label={name} image={STATE_ARMS[code]} selected={value === code} onPress={() => onChange(code)} />
      ))}
    </ChoiceGrid>
  );
}

const styles = StyleSheet.create({
  grid: { flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.md },
  // Two columns with a small gutter.
  cell: { width: '48.8%' },
  choice: {
    alignItems: 'center',
    gap: space.ml,
    borderWidth: 2,
    borderRadius: radii.lg,
    padding: space.lg,
    minHeight: 52,
  },
  label: { flex: 1, fontSize: font.size.base, fontWeight: font.weight.bold },
  check: { fontWeight: font.weight.black, fontSize: font.size.lg },
  image: { width: 28, height: 28 },
});
