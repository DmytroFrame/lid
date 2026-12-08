import { memo, useCallback, useState, type ReactNode } from 'react';
import { FlatList, Image, Modal, Pressable, StyleSheet, Switch, Text, View, type ImageSourcePropType } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font, radii, space, type Theme } from '@lid/tokens/theme';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../theme';
import { useDir, type Dir } from './dir';

/** `icon`: optional picture before the label (a state's coat of arms). */
export type Option<T> = { value: T; label: string; icon?: ImageSourcePropType };

const ROW_H = 52;

/** Settings row with a value that opens a bottom sheet to pick another one (the web's <select>). */
export function SelectRow<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (v: T) => void;
}) {
  const t = useTheme();
  const dir = useDir();
  const [open, setOpen] = useState(false);
  const option = options.find((o) => o.value === value);
  const current = option?.label ?? '';
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current}`}
        style={({ pressed }) => [styles.setting, dir.row, pressed && styles.pressed]}
      >
        <Text style={[styles.label, { color: t.text }, dir.text]}>{label}</Text>
        <View style={[styles.value, dir.row, { backgroundColor: t.surface2 }]}>
          {option?.icon && <Image source={option.icon} style={styles.icon} resizeMode="contain" />}
          <Text style={[styles.valueText, { color: t.text }]} numberOfLines={1}>
            {current}
          </Text>
        </View>
      </Pressable>
      {open && (
        <SelectSheet
          title={label}
          value={value}
          options={options}
          onClose={() => setOpen(false)}
          onChange={(v) => {
            setOpen(false);
            if (v !== value) onChange(v);
          }}
        />
      )}
    </>
  );
}

export function SelectSheet<T extends string | number>({
  title,
  value,
  options,
  onChange,
  onClose,
}: {
  title: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (v: T) => void;
  onClose: () => void;
}) {
  const t = useTheme();
  const dir = useDir();
  const insets = useSafeAreaInsets();
  const selected = Math.max(0, options.findIndex((o) => o.value === value));
  const pick = useCallback(
    (v: T) => {
      haptic('tap');
      onChange(v);
    },
    [onChange],
  );
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <Pressable style={[styles.backdrop, { backgroundColor: t.scrim }]} onPress={onClose} accessibilityLabel="✕" />
      <Animated.View
        entering={SlideInDown.duration(220)}
        accessibilityViewIsModal
        style={[
          styles.sheet,
          { backgroundColor: t.surface, borderColor: t.border, paddingBottom: insets.bottom + space.md },
        ]}
      >
        <View style={[styles.grabber, { backgroundColor: t.border }]} />
        <Text style={[styles.title, { color: t.text }, dir.text]} accessibilityRole="header">
          {title}
        </Text>
        <FlatList
          data={options}
          keyExtractor={(o) => String(o.value)}
          initialScrollIndex={selected > 6 ? selected - 3 : 0}
          getItemLayout={(_, index) => ({ length: ROW_H, offset: ROW_H * index, index })}
          renderItem={({ item }) => <OptionRow option={item} on={item.value === value} onPick={pick} t={t} dir={dir} />}
        />
      </Animated.View>
    </Modal>
  );
}

/** Settings row with an on/off switch (the web's checkbox .switch), with an optional hint line. */
export function SwitchRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const t = useTheme();
  const dir = useDir();
  return (
    <View style={[styles.setting, dir.row]}>
      <View style={styles.labelBox}>
        <Text style={[styles.label, { color: t.text }, dir.text]}>{label}</Text>
        {hint ? <Text style={[styles.hint, { color: t.muted }, dir.text]}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ true: t.green, false: t.border }}
        thumbColor="#ffffff"
        ios_backgroundColor={t.border}
      />
    </View>
  );
}

type OptionRowProps<T> = { option: Option<T>; on: boolean; onPick: (v: T) => void; t: Theme; dir: Dir };

const OptionRow = memo(function OptionRow<T extends string | number>({
  option,
  on,
  onPick,
  t,
  dir,
}: OptionRowProps<T>) {
  return (
    <Pressable
      onPress={() => onPick(option.value)}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        styles.option,
        dir.row,
        on && { backgroundColor: t.surface2 },
        pressed && { backgroundColor: t.surface2 },
      ]}
    >
      {option.icon && <Image source={option.icon} style={styles.optionIcon} resizeMode="contain" />}
      <Text style={[styles.optionText, { color: on ? t.blue : t.text }, dir.text]} numberOfLines={1}>
        {option.label}
      </Text>
      {on && <Text style={[styles.check, { color: t.brand }]}>✓</Text>}
    </Pressable>
  );
}) as <T extends string | number>(p: OptionRowProps<T>) => ReactNode;

const styles = StyleSheet.create({
  setting: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.lg,
    paddingVertical: space.lg,
    minHeight: 48,
  },
  pressed: { opacity: 0.7 },
  labelBox: { flexShrink: 1, gap: space.xxs },
  hint: { fontSize: font.size.xs, fontWeight: font.weight.medium },
  label: { flexShrink: 1, fontSize: font.size.base, fontWeight: font.weight.bold },
  value: { maxWidth: '55%', alignItems: 'center', gap: space.sm, paddingHorizontal: space.ml, paddingVertical: space.sm, borderRadius: 10 },
  icon: { width: 18, height: 18 },
  optionIcon: { width: 28, height: 28 },
  valueText: { flexShrink: 1, fontSize: font.size.base, fontWeight: font.weight.semibold },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '70%',
    borderTopLeftRadius: radii.xxl,
    borderTopRightRadius: radii.xxl,
    borderWidth: 2,
    borderBottomWidth: 0,
    paddingTop: space.md,
  },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: space.md },
  title: {
    fontSize: font.size.lg,
    fontWeight: font.weight.heavy,
    paddingHorizontal: space.xl,
    paddingBottom: space.md,
  },
  option: { height: ROW_H, alignItems: 'center', gap: space.lg, paddingHorizontal: space.xl },
  optionText: { flex: 1, fontSize: font.size.base, fontWeight: font.weight.bold },
  check: { fontSize: font.size.lg, fontWeight: font.weight.black },
});
