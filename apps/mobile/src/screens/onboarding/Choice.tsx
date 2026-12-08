import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { STATES } from '@lid/shared/constants';
import { font, radii, space } from '@lid/tokens/theme';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme';
import { useDir } from '../profile/dir';

/** The web's .choice tile: 3D-bordered button in a two-column grid, blue when selected, ✓ when current. */
export const Choice = memo(function Choice({
  label,
  badge,
  selected,
  check,
  onPress,
}: {
  label: string;
  /** Short text in a round badge before the label (state code instead of the web's coat of arms). */
  badge?: string;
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
      {badge && (
        <View style={[styles.badge, { backgroundColor: t.surface2, borderColor: t.border }]}>
          <Text style={[styles.badgeText, { color: t.muted }]}>{badge}</Text>
        </View>
      )}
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
        <Choice key={code} label={name} badge={code} selected={value === code} onPress={() => onChange(code)} />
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
  badge: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: font.size.xxs, fontWeight: font.weight.heavy },
});
