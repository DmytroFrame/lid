import { StyleSheet, Text, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { font, space } from '@lid/tokens/theme';
import { useTheme } from '../theme';

export function PlaceholderScreen() {
  const t = useTheme();
  const route = useRoute();
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: t.bg }]} edges={['top']}>
      <View style={styles.center}>
        <Text style={[styles.title, { color: t.text }]}>{route.name}</Text>
        <Text style={{ color: t.muted }}>Coming soon</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  title: { fontSize: font.size.h1, fontWeight: font.weight.heavy },
});
