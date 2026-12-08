import { StyleSheet, View } from 'react-native';
import { useT } from '@lid/core/i18n';
import { updateSettings, useStore } from '@lid/core/store';
import { font, space } from '@lid/tokens/theme';
import { enablePush, PUSH_AVAILABLE, usePushSubscribed } from '../../lib/push';
import { Button, Card, Txt } from '../../ui';
import { LinkButton } from '../onboarding/LinkButton';
import { useDir } from '../profile/dir';

/** Home screen card offering notifications once the learner has started (dismissable). */
export function PushPrompt({ show }: { show: boolean }) {
  const t = useT();
  const dir = useDir();
  const dismissed = useStore((s) => s.settings.pushPromptDismissed);
  const subscribed = usePushSubscribed();
  if (!PUSH_AVAILABLE || !show || dismissed || subscribed !== false) return null;
  const close = () => updateSettings({ pushPromptDismissed: true });
  return (
    <Card>
      <Txt style={[styles.title, dir.text]}>{t.pushPromptTitle}</Txt>
      <Txt variant="small" style={dir.text}>
        {t.pushPromptBody}
      </Txt>
      <View style={[styles.actions, dir.row]}>
        <Button
          title={t.pushEnable}
          icon="🔔"
          block={false}
          onPress={() => void enablePush().then((ok) => ok && close())}
        />
        <LinkButton title={t.notNow} onPress={close} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontWeight: font.weight.heavy, fontSize: font.size.lg },
  actions: { alignItems: 'center', flexWrap: 'wrap', gap: space.md },
});
