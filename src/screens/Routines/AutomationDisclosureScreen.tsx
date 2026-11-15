/**
 * AutomationDisclosureScreen — prominent, honest disclosure shown BEFORE the
 * user is ever directed to system Accessibility settings.
 *
 * This screen exists for Play compliance and user trust: enabling the
 * accessibility service is a sensitive grant, so the user must understand
 * exactly what Task Thread observes, where that data goes, and what routines
 * can and cannot do — before they tap anything in system settings.
 */
import React, {useCallback, useState} from 'react';
import {View} from 'react-native';
import {Text, Button} from 'react-native-paper';
import {useNavigation} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';

import {useTheme} from '../../hooks';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {automationBridge} from '../../automation/AutomationBridge';
import {routineStore} from '../../automation/routineStore';
import {createDisclosureStyles} from './styles';

export const AutomationDisclosureScreen: React.FC = () => {
  const theme = useTheme();
  const styles = createDisclosureStyles(theme);
  const navigation = useNavigation<any>();
  const [busy, setBusy] = useState(false);

  const handleContinue = useCallback(async () => {
    setBusy(true);
    try {
      await routineStore.setDisclosureAccepted(true);
    } catch {
      // Non-fatal: the disclosure was still shown and read.
    } finally {
      setBusy(false);
    }
    automationBridge.openAccessibilitySettings();
    navigation.goBack();
  }, [navigation]);

  const handleNotNow = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ThreadPage
        title="Automation access"
        eyebrow="Permission review"
        description="Before you enable automation access, understand what your routines can observe and control.">
        <Text variant="bodyMedium" style={styles.body}>
          Routines work through Android's accessibility service, which is a
          powerful permission. Here's exactly what that means in Task Thread —
          please read before continuing.
        </Text>

        <ThreadSection>
          <Text variant="titleSmall">What the service observes</Text>
          <Text variant="bodyMedium" style={styles.pointBody}>
            To run a routine, Task Thread reads the on-screen content of the
            apps your routines interact with — button labels, text fields, and
            layout — so it can find the right element and verify each step. It
            only reads the screen while a routine is running or recording.
          </Text>
        </ThreadSection>
        <ThreadSection>
          <Text variant="titleSmall">Where your data goes</Text>
          <Text variant="bodyMedium" style={styles.pointBody}>
            Nowhere. All processing happens on this device. Screen content,
            recordings, and routines never leave your phone and are never sent
            to Task Thread servers or third parties.
          </Text>
        </ThreadSection>
        <ThreadSection>
          <Text variant="titleSmall">What routines can do</Text>
          <Text variant="bodyMedium" style={styles.pointBody}>
            Routines only replay steps you defined yourself — taps, text entry,
            scrolling, and navigation, in the exact order you set. The Routines
            feature never invents new steps or decides on its own what to do. A
            routine starts only when you start it yourself or explicitly ask a
            Thread to run it.
          </Text>
        </ThreadSection>
        <ThreadSection>
          <Text variant="titleSmall">Passwords and sensitive input</Text>
          <Text variant="bodyMedium" style={styles.pointBody}>
            Password fields are never read or stored. Anything you type while
            recording is captured as '***' — you fill in the real text yourself
            afterwards, and it stays on this device.
          </Text>
        </ThreadSection>
        <ThreadSection>
          <Text variant="titleSmall">Limits you should know</Text>
          <Text variant="bodyMedium" style={styles.pointBody}>
            Some apps (banking, DRM-protected) block accessibility access and
            routines may not work in them. On Android 17 with Advanced
            Protection enabled, the system can silently revoke this access even
            after you grant it — if routines stop responding, check the setting
            again.
          </Text>
        </ThreadSection>

        <Text variant="bodySmall" style={styles.footnote}>
          You can revoke this access at any time in Android Settings →
          Accessibility → Task Thread Automation. You will be taken to system
          settings next.
        </Text>

        <View style={styles.actions}>
          <Button
            mode="contained"
            onPress={handleContinue}
            loading={busy}
            disabled={busy}>
            I understand — open Accessibility settings
          </Button>
          <Button mode="text" onPress={handleNotNow} disabled={busy}>
            Not now
          </Button>
        </View>
      </ThreadPage>
    </SafeAreaView>
  );
};
