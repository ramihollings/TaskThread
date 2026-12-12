import React, {useEffect, useState} from 'react';
import {View} from 'react-native';
import {Button, SegmentedButtons, Text} from 'react-native-paper';
import {observer} from 'mobx-react-lite';

import {modelStore} from '../../store';
import {privacyStore} from '../../store/PrivacyStore';
import {firebaseNativeBridge} from '../../services/firebase/firebaseNativeBridge';
import type {PerformanceMode} from '../../services/deviceRules/runtimeProfile';
import {useTheme} from '../../hooks';
import {createStyles} from './styles';

const descriptions = {
  saver: 'Uses fewer threads and smaller batches to conserve power.',
  balanced: 'Adapts to low battery and system power saving.',
  maximum: 'Uses your full settings unless heat or memory limits apply.',
};

export const DevicePerformance = observer(() => {
  const styles = createStyles(useTheme());
  const [reports, setReports] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    void firebaseNativeBridge?.hasCrashReports?.().then(setReports);
  }, []);
  const handleReports = async (send: boolean) => {
    setBusy(true);
    try {
      if (!(await firebaseNativeBridge.handleCrashReports(send)))
        throw new Error();
      setReports(false);
      setNotice(
        send
          ? 'Requested one-time crash report upload.'
          : 'Requested deletion of saved reports.',
      );
    } catch {
      setNotice('Could not process reports. Try again later.');
    } finally {
      setBusy(false);
    }
  };
  const mode = modelStore.performanceMode ?? 'balanced';
  const active = modelStore.activeContextSettings;
  return (
    <View style={styles.settingItemContainer}>
      <Text style={styles.textLabel}>Local performance</Text>
      <SegmentedButtons
        value={mode}
        onValueChange={value =>
          modelStore.setPerformanceMode(value as PerformanceMode)
        }
        buttons={[
          {label: 'Saver', value: 'saver'},
          {label: 'Balanced', value: 'balanced'},
          {label: 'Max', value: 'maximum'},
        ]}
      />
      <Text style={styles.textDescription}>
        {descriptions[mode]} Applies the next time you load a model.
      </Text>
      {modelStore.interruptedModelId ? (
        <Text accessibilityRole="alert" style={styles.textDescription}>
          A model load was interrupted. Automatic reload is paused. Select it in
          Models to retry with less memory.
        </Text>
      ) : null}
      {active && modelStore.loadAdjustment ? (
        <Text style={styles.textDescription}>
          {modelStore.loadAdjustment} · {active.n_threads} threads ·{' '}
          {active.n_ctx} tokens
        </Text>
      ) : null}
      {reports ? (
        <>
          <Text style={styles.textLabel}>Saved crash reports</Text>
          <Text style={styles.textDescription}>
            Reports may include device details, error messages and stack traces.
            Send them once to Firebase Crashlytics or delete them. Automatic
            sharing stays off.
          </Text>
          <Button
            disabled={busy || !privacyStore.hydrated || privacyStore.localOnly}
            onPress={() => handleReports(true)}>
            Send reports once
          </Button>
          <Button disabled={busy} onPress={() => handleReports(false)}>
            Delete reports
          </Button>
        </>
      ) : null}
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.textDescription}>
          {notice}
        </Text>
      ) : null}
    </View>
  );
});
