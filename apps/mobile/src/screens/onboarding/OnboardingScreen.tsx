import { useEffect, useState, type ReactNode } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { LANG_NAMES, sortLangs, UI_LANGS, type UiLang } from '@lid/shared/constants';
import { ApiError } from '@lid/core/api';
import { createProfile, randomIdentity, restoreProfile } from '@lid/core/account';
import { useT } from '@lid/core/i18n';
import { isTrLang, updateSettings, useStore } from '@lid/core/store';
import { flush } from '@lid/core/sync';
import { font, radii, space } from '@lid/tokens/theme';
import type { RootStackParamList } from '../../navigation';
import { useTheme } from '../../theme';
import { Button, Screen, Txt } from '../../ui';
import { useDir } from '../profile/dir';
import { Choice, ChoiceGrid, StatePicker } from './Choice';
import { IdentityEditor, type Identity } from './IdentityEditor';
import { LinkButton } from './LinkButton';

type Step = 'welcome' | 'profile' | 'restore' | 'state';

const LANGS = sortLangs(UI_LANGS);

/**
 * First start: language → profile (or restore from a recovery code) → federal state. RootNavigator swaps to
 * the tabs by itself once a profile and a state exist. With `initial: 'profile'` it is the "add profile" modal.
 */
export function OnboardingScreen() {
  const t = useT();
  const th = useTheme();
  const dir = useDir();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Onboarding'>>();
  const modal = params?.initial === 'profile';
  const hasProfile = useStore((s) => s.activeId !== null);
  const state = useStore((s) => s.settings.state);
  const [step, setStep] = useState<Step>(params?.initial ?? (hasProfile ? 'state' : 'welcome'));
  const [identity, setIdentity] = useState<Identity>(() => ({ ...randomIdentity(), name: '' }));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // In the modal the stack closes it; on first start the navigator swaps to the tabs.
  const onDone = () => {
    if (navigation.canGoBack()) navigation.goBack();
  };
  const onCancel = modal ? () => navigation.goBack() : undefined;

  // Android back steps back to the language choice on first start instead of leaving the app.
  useEffect(() => {
    if (modal || step === 'welcome' || step === 'state') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setError('');
      setStep('welcome');
      return true;
    });
    return () => sub.remove();
  }, [modal, step]);

  const afterProfile = () => {
    void flush();
    if (state) onDone();
    else setStep('state');
  };

  const submitProfile = async () => {
    setBusy(true);
    setError('');
    try {
      await createProfile({ ...identity, name: identity.name.trim() });
      afterProfile();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 429 ? t.tooManyAttempts : t.offline);
    } finally {
      setBusy(false);
    }
  };

  const submitRestore = async () => {
    setBusy(true);
    setError('');
    try {
      await restoreProfile(code);
      afterProfile();
    } catch {
      setError(t.restoreFailed);
    } finally {
      setBusy(false);
    }
  };

  const errorLine = error ? <Text style={[styles.error, { color: th.red }, dir.text]}>{error}</Text> : null;

  if (step === 'welcome') {
    return (
      <Layout
        bottom={
          <>
            <Button title={t.start} onPress={() => setStep('profile')} />
            <LinkButton title={t.restore} onPress={() => setStep('restore')} />
          </>
        }
      >
        <View style={styles.hero}>
          <Text style={styles.heroEmoji}>🇩🇪</Text>
          <Txt variant="h1" style={styles.center} accessibilityRole="header">
            {t.appName}
          </Txt>
          <Txt variant="muted" style={styles.center}>
            {t.tagline}
          </Txt>
        </View>
        <View style={styles.field}>
          <Txt variant="label" style={dir.text}>
            {t.chooseLanguage}
          </Txt>
          <ChoiceGrid>
            {LANGS.map((l) => (
              <LangChoice key={l} lang={l} />
            ))}
          </ChoiceGrid>
        </View>
      </Layout>
    );
  }

  if (step === 'profile') {
    return (
      <Layout
        onCancel={onCancel}
        cancelLabel={t.quit}
        bottom={
          <>
            <Button title={t.continue} disabled={busy || identity.name.trim().length < 2} onPress={submitProfile} />
            <LinkButton title={t.restore} onPress={() => setStep('restore')} />
          </>
        }
      >
        <Txt variant="h2" style={dir.text} accessibilityRole="header">
          {t.createProfile}
        </Txt>
        <IdentityEditor value={identity} onChange={setIdentity} />
        {errorLine}
      </Layout>
    );
  }

  if (step === 'restore') {
    return (
      <Layout
        onCancel={onCancel}
        cancelLabel={t.quit}
        bottom={
          <>
            <Button title={t.continue} disabled={busy || code.trim().length < 20} onPress={submitRestore} />
            <LinkButton title={t.createProfile} onPress={() => setStep('profile')} />
          </>
        }
      >
        <Txt variant="h2" style={dir.text} accessibilityRole="header">
          {t.restore}
        </Txt>
        <Txt variant="muted" style={dir.text}>
          {t.restoreHint}
        </Txt>
        <View style={styles.field}>
          <Txt variant="label" style={dir.text}>
            {t.restoreCode}
          </Txt>
          <TextInput
            style={[styles.code, { borderColor: th.border, backgroundColor: th.surface2, color: th.text }]}
            value={code}
            onChangeText={setCode}
            multiline
            numberOfLines={3}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            autoComplete="off"
            textContentType="none"
            accessibilityLabel={t.restoreCode}
          />
        </View>
        {errorLine}
      </Layout>
    );
  }

  return (
    <Layout onCancel={onCancel} cancelLabel={t.quit}>
      <Txt variant="h2" style={dir.text} accessibilityRole="header">
        {t.chooseState}
      </Txt>
      <Txt variant="muted" style={dir.text}>
        {t.chooseStateHint}
      </Txt>
      <StatePicker
        value={state}
        onChange={(st) => {
          updateSettings({ state: st });
          onDone();
        }}
      />
    </Layout>
  );
}

function LangChoice({ lang }: { lang: UiLang }) {
  const current = useStore((s) => s.settings.uiLang === lang);
  return (
    <Choice
      label={LANG_NAMES[lang]}
      check={current}
      // German speakers keep their current translation language; German itself isn't a target.
      onPress={() => updateSettings(isTrLang(lang) ? { uiLang: lang, trLang: lang } : { uiLang: lang })}
    />
  );
}

/** Scrolling content with the actions pinned below it (.bottom-actions), lifted above the keyboard. */
function Layout({
  children,
  bottom,
  onCancel,
  cancelLabel,
}: {
  children: ReactNode;
  bottom?: ReactNode;
  onCancel?: () => void;
  cancelLabel?: string;
}) {
  const th = useTheme();
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen edges={['top', 'bottom']} contentStyle={styles.grow}>
        {onCancel && (
          <Pressable
            onPress={onCancel}
            accessibilityRole="button"
            accessibilityLabel={cancelLabel}
            hitSlop={12}
            style={styles.close}
          >
            <Text style={[styles.closeText, { color: th.muted }]}>✕</Text>
          </Pressable>
        )}
        {children}
        {bottom && <View style={styles.bottom}>{bottom}</View>}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  center: { textAlign: 'center' },
  hero: { alignItems: 'center', paddingTop: space.xxxl, paddingBottom: space.md, gap: space.sm },
  heroEmoji: { fontSize: 72 },
  field: { gap: space.md },
  bottom: { marginTop: 'auto', paddingTop: space.xl, alignItems: 'stretch', gap: space.xs },
  close: { alignSelf: 'flex-start', padding: space.xs },
  closeText: { fontSize: 22, fontWeight: font.weight.heavy },
  error: { fontWeight: font.weight.bold, fontSize: font.size.sm },
  code: {
    borderWidth: 2,
    borderRadius: radii.md,
    padding: space.lg,
    minHeight: 96,
    fontFamily: Platform.select({ ios: font.mono, default: 'monospace' }),
    fontSize: font.size.sm,
    textAlignVertical: 'top',
  },
});
