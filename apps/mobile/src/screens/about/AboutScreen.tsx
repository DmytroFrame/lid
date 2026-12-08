import { memo } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useT } from '@lid/core/i18n';
import { useStore } from '@lid/core/store';
import { font, radii, space } from '@lid/tokens/theme';
import { useTheme } from '../../theme';
import { Card, Screen, Txt } from '../../ui';
import { useDir } from '../profile/dir';
import { LICENSES } from './licenses';
import { versionLabel } from './version';

/** About, credits and third-party licences — bundled with the app, so it also works offline. */
export function AboutScreen() {
  const t = useT();
  const th = useTheme();
  const dir = useDir();
  const navigation = useNavigation();
  const uiLang = useStore((s) => s.settings.uiLang);
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={[styles.header, dir.row]}>
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel={t.quit}
          hitSlop={12}
          style={styles.back}
        >
          <Text style={[styles.backText, { color: th.muted }]}>{dir.rtl ? '→' : '←'}</Text>
        </Pressable>
        <Txt variant="h2" accessibilityRole="header">
          {t.about}
        </Txt>
      </View>

      <Card>
        <Txt style={dir.text}>💬 {t.feedbackNote}</Txt>
        <Txt variant="muted" style={dir.text}>
          🤖 {t.madeWith}
        </Txt>
      </Card>

      <Txt variant="small" style={dir.text}>
        {t.aboutText}
      </Txt>
      <Txt variant="small" style={dir.text}>
        {t.version} {versionLabel(uiLang, t.builtAt)}
      </Txt>

      <Txt variant="h3" style={dir.text} accessibilityRole="header">
        {t.sources}
      </Txt>
      <Licences />
    </Screen>
  );
}

const URL_RE = /(https?:\/\/\S+)/g;

/** The licence text, monospaced like the web's <pre>, with tappable links. Static, so it renders once. */
const Licences = memo(function Licences() {
  const th = useTheme();
  const parts = LICENSES.split(URL_RE);
  return (
    <View style={[styles.licences, { backgroundColor: th.surface2 }]}>
      <Text style={[styles.mono, { color: th.text }]} selectable>
        {parts.map((part, i) =>
          i % 2 === 1 ? (
            <Text
              key={i}
              style={[styles.link, { color: th.blue }]}
              accessibilityRole="link"
              onPress={() => void Linking.openURL(part)}
            >
              {part}
            </Text>
          ) : (
            part
          ),
        )}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space.lg },
  back: { padding: space.xs },
  backText: { fontSize: 24, fontWeight: font.weight.heavy },
  licences: { borderRadius: radii.md, padding: space.lg },
  mono: {
    fontFamily: Platform.select({ ios: font.mono, default: 'monospace' }),
    fontSize: font.size.xs,
    lineHeight: 17,
  },
  link: { textDecorationLine: 'underline' },
});
