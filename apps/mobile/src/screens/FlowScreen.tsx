import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { buttonColors, font, layout, radii, space } from '@lid/tokens/theme';
import { useTheme } from '../theme';

/** Placeholder for full-screen flows pushed on the root native stack. */
export function FlowScreen() {
  const t = useTheme();
  const nav = useNavigation();
  const b = buttonColors.primary;
  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      <Text style={{ color: t.muted }}>Full-screen flow placeholder</Text>
      <Pressable style={[styles.btn, { backgroundColor: b.bg, borderColor: b.border }]} onPress={() => nav.goBack()}>
        <Text style={[styles.btnText, { color: b.text }]}>Close</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl },
  btn: {
    borderWidth: layout.buttonBorder,
    borderBottomWidth: layout.buttonBorderBottom,
    borderRadius: radii.card,
    paddingVertical: space.lg,
    paddingHorizontal: 18,
  },
  btnText: { fontWeight: font.weight.heavy, fontSize: font.size.base, textTransform: 'uppercase' },
});
