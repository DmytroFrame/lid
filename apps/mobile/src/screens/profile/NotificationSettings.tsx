import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { DEFAULT_REMIND_AT } from '@lid/shared/push';
import { useT } from '@lid/core/i18n';
import { updateSettings, useStore, type PushPrefs } from '@lid/core/store';
import { space } from '@lid/tokens/theme';
import { disablePush, enablePush, PUSH_AVAILABLE, sendTestPush, usePushSubscribed } from '../../lib/push';
import { useTheme } from '../../theme';
import { Button, Txt } from '../../ui';
import { LinkButton } from '../onboarding/LinkButton';
import { useDir } from './dir';
import { SelectRow, SwitchRow, type Option } from './SelectSheet';

/** 06:00 … 22:00 every 30 minutes. */
const TIMES = Array.from({ length: 33 }, (_, i) => 6 * 60 + i * 30);
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Shown while native push isn't wired up (lib/push.ts). TODO: move into @lid/core strings as `pushComingSoon`
 * (the web's pushUnsupported talks about "this browser").
 */
/** Profile → Notifications: turn push on/off for this device and choose what to receive. */
export function NotificationSettings() {
  const t = useT();
  const dir = useDir();
  const prefs = useStore((s) => s.settings.push);
  const subscribed = usePushSubscribed();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const set = (patch: Partial<PushPrefs>) => updateSettings({ push: { ...prefs, ...patch } });

  if (!PUSH_AVAILABLE) {
    return (
      <Txt variant="small" style={[styles.note, dir.text]}>
        {t.pushComingSoon}
      </Txt>
    );
  }
  if (!subscribed) {
    return (
      <View style={styles.enable}>
        <Button
          title={t.pushEnable}
          icon="🔔"
          disabled={busy || subscribed === null}
          onPress={async () => {
            setBusy(true);
            setNote('');
            const ok = await enablePush().catch(() => false);
            if (!ok) setNote(t.pushFailed);
            setBusy(false);
          }}
        />
        {note ? (
          <Txt variant="small" style={dir.text}>
            {note}
          </Txt>
        ) : null}
      </View>
    );
  }
  const times: Option<number>[] = [{ value: -1, label: t.off }, ...TIMES.map((m) => ({ value: m, label: hhmm(m) }))];
  return (
    <>
      <SelectRow
        label={t.pushDaily}
        value={prefs.remindAt ?? -1}
        options={times}
        onChange={(v) => set({ remindAt: v === -1 ? null : v })}
      />
      <Divider />
      <SwitchRow
        label={t.pushStreak}
        hint={t.pushStreakHint}
        value={prefs.streakAlerts}
        onChange={(streakAlerts) => set({ streakAlerts })}
      />
      <Divider />
      <SwitchRow
        label={t.pushLive}
        hint={t.pushLiveHint}
        value={prefs.liveAlerts}
        onChange={(liveAlerts) => set({ liveAlerts })}
      />
      <View style={[styles.actions, dir.row]}>
        <LinkButton
          title={t.pushTest}
          onPress={() =>
            sendTestPush().then(
              () => setNote(t.pushTestSent),
              () => setNote('…'),
            )
          }
        />
        <LinkButton
          title={t.pushDisable}
          danger
          onPress={() => {
            void disablePush();
            set({ remindAt: DEFAULT_REMIND_AT });
          }}
        />
      </View>
      {note ? (
        <Txt variant="small" style={dir.text}>
          {note}
        </Txt>
      ) : null}
    </>
  );
}

/** Hairline between settings rows (.setting + .setting). */
export function Divider() {
  const th = useTheme();
  return <View style={[styles.divider, { backgroundColor: th.border }]} />;
}

const styles = StyleSheet.create({
  note: { paddingVertical: space.md },
  enable: { paddingVertical: space.sm, gap: space.sm },
  actions: { flexWrap: 'wrap', justifyContent: 'space-between' },
  divider: { height: 1 },
});
