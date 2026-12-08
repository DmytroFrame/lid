import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DAILY_GOAL, PREBUILT_LANGS } from '@lid/shared/constants';
import { areaColors, buttonColors, font, layout, radii, space } from '@lid/tokens/theme';
import { nativePlatform } from '../platform';
import { IMAGES } from '../data/images';
import { lastSelfCheck } from '../selfCheck';
import { useTheme } from '../theme';

/** Scaffold-only screen: proves workspace packages, bundled data, images and native modules resolve. */
export function HomeScreen() {
  const t = useTheme();
  const nav = useNavigation();
  const questions = useQuery({ queryKey: ['questions'], queryFn: () => nativePlatform.loadQuestions() });
  const tr = useQuery({ queryKey: ['tr', 'uk', 0], queryFn: () => nativePlatform.loadTranslationChunk('uk', 0) });
  const firstImg = questions.data?.find((q) => q.img)?.img;
  const check = lastSelfCheck() ?? {};
  const b = buttonColors.primary;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: t.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: t.text }]}>Leben in DE</Text>
        <View style={[styles.card, { backgroundColor: t.surface2, borderColor: t.border }]}>
          <Row label="Questions bundled" value={String(questions.data?.length ?? '…')} />
          <Row label="uk chunk 0" value={`${tr.data ? Object.keys(tr.data).length : '…'} translations`} />
          <Row label="Daily goal (@lid/shared)" value={String(DAILY_GOAL)} />
          <Row label="Prebuilt languages" value={PREBUILT_LANGS.join(', ')} />
          <Row label="Device language" value={nativePlatform.deviceLang()} />
          <Row label="Online" value={String(nativePlatform.isOnline())} />
        </View>
        <View style={styles.areas}>
          {Object.entries(areaColors).map(([area, color]) => (
            <View key={area} style={[styles.area, { backgroundColor: color }]} />
          ))}
        </View>
        {firstImg && IMAGES[firstImg] ? (
          <Image source={IMAGES[firstImg]} style={styles.img} resizeMode="contain" />
        ) : null}
        <View style={[styles.card, { backgroundColor: t.surface2, borderColor: t.border }]}>
          {Object.entries(check).map(([k, v]) => (
            <Row key={k} label={k} value={v} />
          ))}
        </View>
        <Pressable
          style={[styles.btn, { backgroundColor: b.bg, borderColor: b.border }]}
          onPress={() => nav.navigate('Flow', { title: 'Practice' })}
        >
          <Text style={[styles.btnText, { color: b.text }]}>Open flow</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: t.muted }]}>{label}</Text>
      <Text style={[styles.value, { color: t.text }]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space.screen, gap: space.lg },
  title: { fontSize: font.size.display, fontWeight: font.weight.black },
  card: { borderWidth: layout.buttonBorder, borderRadius: radii.card, padding: space.lg, gap: space.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  label: { fontSize: font.size.sm, fontWeight: font.weight.bold },
  value: { fontSize: font.size.sm, fontWeight: font.weight.heavy, flexShrink: 1, textAlign: 'right' },
  areas: { flexDirection: 'row', gap: space.md },
  area: { flex: 1, height: 10, borderRadius: radii.pill },
  img: { width: '100%', height: 160, borderRadius: radii.md },
  btn: {
    borderWidth: layout.buttonBorder,
    borderBottomWidth: layout.buttonBorderBottom,
    borderRadius: radii.card,
    paddingVertical: space.lg,
    alignItems: 'center',
  },
  btnText: { fontWeight: font.weight.heavy, fontSize: font.size.base, textTransform: 'uppercase' },
});
