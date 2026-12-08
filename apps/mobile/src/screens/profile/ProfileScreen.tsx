import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LANG_NAMES, sortLangs, STATES, TR_LANGS, UI_LANGS, type Lang, type UiLang } from '@lid/shared/constants';
import { deleteAccount, recoveryCode, removeProfile } from '@lid/core/account';
import { api } from '@lid/core/api';
import { useT } from '@lid/core/i18n';
import {
  activeExams,
  activeProfile,
  setState,
  updateSettings,
  useStore,
  type ExamResult,
  type Numbering,
  type Profile,
} from '@lid/core/store';
import { accuracy, displayStats, flush, pullProgress, refreshStats } from '@lid/core/sync';
import { font, radii, space, type Theme } from '@lid/tokens/theme';
import { haptic } from '../../lib/haptics';
import { STATE_ARMS } from '../../data/states';
import { useTheme } from '../../theme';
import { Avatar, Button, Card, Screen, Txt } from '../../ui';
import { versionLabel } from '../about/version';
import { IdentityEditor, type Identity } from '../onboarding/IdentityEditor';
import { LinkButton } from '../onboarding/LinkButton';
import { useDir, type Dir } from './dir';
import { Divider, NotificationSettings } from './NotificationSettings';
import { SelectRow, SwitchRow, type Option } from './SelectSheet';

const UI_OPTIONS: Option<UiLang>[] = sortLangs(UI_LANGS).map((l) => ({ value: l, label: LANG_NAMES[l] }));
const TR_OPTIONS: Option<Lang>[] = sortLangs(TR_LANGS).map((l) => ({ value: l, label: LANG_NAMES[l] }));
const STATE_OPTIONS: Option<string>[] = Object.entries(STATES).map(([code, name]) => ({
  value: code,
  label: name,
  icon: STATE_ARMS[code],
}));
const MONO = Platform.select({ ios: font.mono, default: 'monospace' });

export function ProfileScreen() {
  const t = useT();
  const th = useTheme();
  const dir = useDir();
  const navigation = useNavigation();
  const profile = useStore(activeProfile);
  const profiles = useStore((s) => s.profiles);
  const uiLang = useStore((s) => s.settings.uiLang);
  const trLang = useStore((s) => s.settings.trLang);
  const vibration = useStore((s) => s.settings.vibration);
  const numbering = useStore((s) => s.settings.numbering);
  const state = useStore((s) => s.settings.state);
  const stats = useStore(displayStats);
  const exams = useStore(activeExams);
  const usage = useStore((s) => (s.activeId ? s.usage[s.activeId] : undefined));
  const [editing, setEditing] = useState<Identity | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  const switchTo = useCallback((id: string) => {
    setState((s) => ({ ...s, activeId: id }));
    void refreshStats();
    void pullProgress({ force: true });
  }, []);

  // The last profile was just removed: the navigator is about to switch to onboarding.
  if (!profile) return null;

  const save = async () => {
    if (!editing) return;
    const next = { ...editing, name: editing.name.trim() };
    try {
      await api.updateMe(profile, next);
      setState((s) => ({ ...s, profiles: s.profiles.map((p) => (p.id === profile.id ? { ...p, ...next } : p)) }));
      setEditing(null);
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  };

  // React Native has no clipboard API of its own; the share sheet offers "Copy" next to the apps.
  const copy = async () => {
    setShowCode(true);
    try {
      const res = await Share.share({ message: recoveryCode(profile) });
      if (res.action !== Share.sharedAction) return;
    } catch {
      return; // the code stays visible for manual copying
    }
    setCopied(true);
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 1500);
  };

  const confirmRemove = () =>
    Alert.alert(t.removeFromDevice, t.removeConfirm, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.removeFromDevice,
        style: 'destructive',
        onPress: async () => {
          await flush(); // don't lose answers that haven't been uploaded yet
          removeProfile(profile.id);
        },
      },
    ]);

  const confirmDelete = () =>
    Alert.alert(t.deleteAccount, t.deleteAccountConfirm, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.deleteAccount,
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAccount(profile);
          } catch {
            Alert.alert(t.offline);
          }
        },
      },
    ]);

  if (editing) {
    return (
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Screen contentStyle={styles.grow}>
          <IdentityEditor value={editing} onChange={setEditing} />
          {saveError && <Text style={[styles.error, { color: th.red }, dir.text]}>{t.offline}</Text>}
          <View style={styles.bottom}>
            <Button title={t.save} disabled={editing.name.trim().length < 2} onPress={save} />
            <LinkButton title="✕" onPress={() => setEditing(null)} />
          </View>
        </Screen>
      </KeyboardAvoidingView>
    );
  }

  return (
    <Screen>
      <Pressable
        onPress={() => setEditing({ name: profile.name, emoji: profile.emoji, color: profile.color })}
        accessibilityRole="button"
        accessibilityHint="✏️"
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <Avatar emoji={profile.emoji} color={profile.color} size={88} />
        <Txt variant="h2" style={styles.center}>
          {profile.name} <Text style={styles.pencil}>✏️</Text>
        </Txt>
      </Pressable>

      <Card style={[styles.statsRow, dir.row]}>
        <Stat value={`🔥 ${stats.streak}`} label={t.dayStreak} th={th} />
        <Stat value={`🏅 ${stats.bestStreak}`} label={t.bestStreak} th={th} />
        <Stat value={accuracy(stats.total, stats.wrong)} label={t.accuracy} th={th} />
      </Card>
      {usage && usage.answers > 0 && (
        <Txt variant="small" style={styles.center}>
          🌐 {t.translationUsage}:{' '}
          <Text style={styles.bold}>{Math.round((usage.translated / usage.answers) * 100)}%</Text> ({usage.translated}/
          {usage.answers} {t.ofAnswers})
        </Txt>
      )}

      <Heading dir={dir}>{t.examHistory}</Heading>
      <Card style={styles.listCard}>
        {exams.length === 0 && <Txt variant="small">{t.noExams}</Txt>}
        {exams.slice(0, 10).map((e, i) => (
          <ExamRow key={e.id} exam={e} first={i === 0} uiLang={uiLang} th={th} dir={dir} />
        ))}
      </Card>

      <Heading dir={dir}>{t.notifications}</Heading>
      <Card style={styles.settings}>
        <NotificationSettings />
      </Card>

      <Heading dir={dir}>{t.settings}</Heading>
      <Card style={styles.settings}>
        <SelectRow
          label={t.interfaceLanguage}
          value={uiLang}
          options={UI_OPTIONS}
          onChange={(l) => updateSettings({ uiLang: l })}
        />
        <Divider />
        <SelectRow
          label={t.translationLanguage}
          value={trLang}
          options={TR_OPTIONS}
          onChange={(l) => updateSettings({ trLang: l })}
        />
        <Divider />
        <SwitchRow
          label={t.vibration}
          value={vibration}
          onChange={(on) => {
            updateSettings({ vibration: on });
            if (on) haptic('success');
          }}
        />
        <Divider />
        <SelectRow<Numbering>
          label={t.numbering}
          value={numbering}
          options={[
            { value: '2025', label: t.numbering2025 },
            { value: '2014', label: t.numbering2014 },
          ]}
          onChange={(n) => updateSettings({ numbering: n })}
        />
        <Divider />
        <SelectRow
          label={t.state}
          value={state ?? ''}
          options={STATE_OPTIONS}
          onChange={(st) => updateSettings({ state: st })}
        />
      </Card>

      <Heading dir={dir}>{t.switchProfile}</Heading>
      <Card style={styles.listCard}>
        {profiles.map((p, i) => (
          <ProfileRow
            key={p.id}
            profile={p}
            on={p.id === profile.id}
            first={i === 0}
            onSelect={switchTo}
            th={th}
            dir={dir}
          />
        ))}
        <Pressable
          onPress={() => navigation.navigate('Onboarding', { initial: 'profile' })}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.profileRow,
            styles.rowBorder,
            { borderTopColor: th.border },
            dir.row,
            pressed && styles.pressed,
          ]}
        >
          <View style={[styles.addIcon, { backgroundColor: th.surface2 }]}>
            <Text style={[styles.addText, { color: th.blue }]}>＋</Text>
          </View>
          <Text style={[styles.rowText, { color: th.text }, dir.text]}>{t.addProfile}</Text>
        </Pressable>
      </Card>

      <Heading dir={dir}>{t.recoveryCode}</Heading>
      <Card>
        <Txt variant="small" style={dir.text}>
          {t.recoveryHint}
        </Txt>
        {showCode ? (
          <>
            <Text
              selectable
              onLongPress={copy}
              style={[styles.code, { backgroundColor: th.surface2, color: th.text }]}
              accessibilityLabel={t.recoveryCode}
            >
              {recoveryCode(profile)}
            </Text>
            <Button variant="ghost" title={copied ? t.copied : t.copy} onPress={copy} />
          </>
        ) : (
          <Button variant="ghost" icon="🔑" title={t.recoveryCode} onPress={() => setShowCode(true)} />
        )}
      </Card>

      <Heading dir={dir}>{t.about}</Heading>
      <Card>
        <Txt variant="small" style={dir.text}>
          {t.aboutText}
        </Txt>
        <Txt style={[styles.smallText, dir.text]}>💬 {t.feedbackNote}</Txt>
        <Txt variant="small" style={dir.text}>
          🤖 {t.madeWith}
        </Txt>
        <Txt variant="small" style={dir.text}>
          {t.version} {versionLabel()}
        </Txt>
        <Pressable
          onPress={() => navigation.navigate('About')}
          accessibilityRole="link"
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          <Text style={[styles.aboutLink, { color: th.blue }, dir.text]}>📄 {t.sources}</Text>
        </Pressable>
      </Card>

      <View style={styles.danger}>
        <LinkButton title={t.removeFromDevice} danger onPress={confirmRemove} />
        <LinkButton title={t.deleteAccount} danger onPress={confirmDelete} />
      </View>
    </Screen>
  );
}

function Heading({ children, dir }: { children: string; dir: Dir }) {
  return (
    <Txt variant="h3" style={[styles.heading, dir.text]} accessibilityRole="header">
      {children}
    </Txt>
  );
}

const Stat = memo(function Stat({ value, label, th }: { value: string; label: string; th: Theme }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: th.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: th.muted }]}>{label}</Text>
    </View>
  );
});

const ExamRow = memo(function ExamRow({
  exam: e,
  first,
  uiLang,
  th,
  dir,
}: {
  exam: ExamResult;
  first: boolean;
  uiLang: UiLang;
  th: Theme;
  dir: Dir;
}) {
  const ok = e.score >= 17;
  return (
    <View style={[styles.examRow, dir.row, !first && [styles.rowBorder, { borderTopColor: th.border }]]}>
      <Text style={[styles.examScore, { color: ok ? th.greenDark : th.red }]}>
        {e.score}/{e.total}
      </Text>
      <Text style={[styles.flex, { color: th.text }, dir.text]}>
        {new Date(e.ts).toLocaleDateString(uiLang, { day: 'numeric', month: 'short' })}
        <Text style={{ color: th.muted, fontSize: font.size.sm }}>
          {' '}
          · ⏱ {Math.floor(e.durationS / 60)}:{String(e.durationS % 60).padStart(2, '0')}
        </Text>
      </Text>
      <Text>{ok ? '✅' : '❌'}</Text>
    </View>
  );
});

const ProfileRow = memo(function ProfileRow({
  profile: p,
  on,
  first,
  onSelect,
  th,
  dir,
}: {
  profile: Profile;
  on: boolean;
  first: boolean;
  onSelect: (id: string) => void;
  th: Theme;
  dir: Dir;
}) {
  return (
    <Pressable
      onPress={() => {
        if (on) return;
        haptic('tap');
        onSelect(p.id);
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [
        styles.profileRow,
        dir.row,
        !first && [styles.rowBorder, { borderTopColor: th.border }],
        pressed && styles.pressed,
      ]}
    >
      <Avatar emoji={p.emoji} color={p.color} size={32} />
      <Text style={[styles.rowText, { color: th.text }, dir.text]} numberOfLines={1}>
        {p.name}
      </Text>
      {on && <Text style={[styles.check, { color: th.brand }]}>✓</Text>}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  center: { textAlign: 'center' },
  bold: { fontWeight: font.weight.bold },
  pressed: { opacity: 0.7 },
  error: { fontWeight: font.weight.bold, fontSize: font.size.sm },
  bottom: { marginTop: 'auto', paddingTop: space.xl, gap: space.xs },
  head: { alignItems: 'center', gap: space.md, paddingVertical: space.md },
  pencil: { fontSize: font.size.sm },
  heading: { marginTop: space.md },
  statsRow: { justifyContent: 'space-around' },
  stat: { flex: 1, alignItems: 'center', gap: space.xxs },
  statValue: { fontSize: 20.8, fontWeight: font.weight.heavy },
  statLabel: { fontSize: font.size.xs, fontWeight: font.weight.bold, textAlign: 'center' },
  listCard: { gap: 0, paddingVertical: space.sm },
  settings: { gap: 0, paddingVertical: space.xs, paddingHorizontal: 14 },
  rowBorder: { borderTopWidth: 1 },
  examRow: { alignItems: 'center', gap: space.lg, paddingVertical: space.md },
  examScore: { fontWeight: font.weight.black, minWidth: 52, fontSize: font.size.base },
  profileRow: { alignItems: 'center', gap: space.lg, paddingVertical: space.ml, paddingHorizontal: space.xs },
  rowText: { flex: 1, fontWeight: font.weight.bold, fontSize: font.size.base },
  check: { fontWeight: font.weight.black, fontSize: font.size.lg },
  addIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  addText: { fontWeight: font.weight.black, fontSize: font.size.lg },
  code: { fontFamily: MONO, fontSize: 12.8, padding: space.lg, borderRadius: radii.md, overflow: 'hidden' },
  smallText: { fontSize: font.size.sm },
  aboutLink: { fontWeight: font.weight.heavy, paddingVertical: space.xs },
  danger: { alignItems: 'center', gap: 0 },
});
