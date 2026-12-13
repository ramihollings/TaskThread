/**
 * Settings → "Memory".
 *
 * Persistent agent memory, on-device by default. Consolidation runs
 * on the local model when the app is idle; the cloud option stays off
 * unless the user explicitly turns it on, and the copy says so
 * plainly, with independent permission for saved notes in remote chat.
 */

import React, {useContext, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';

import {observer} from 'mobx-react-lite';
import {Button, Text} from 'react-native-paper';

import {LabeledSwitchRow} from '../../components/ui';

import {useTheme} from '../../hooks';
import {createStyles} from './styles';
import {L10nContext} from '../../utils';

// Direct import (not via the store index) — same module-cycle lesson as
// providerAuthStore: stores pulled in during the index's own evaluation
// can resolve to undefined through the index re-export.
import {
  checkMemoryPack,
  setMemoryPackInstalled,
} from '../../services/memory/semanticPack';
import {memoryStore} from '../../store/MemoryStore';
import {ROUTES} from '../../utils/navigationConstants';

export const MemorySection: React.FC<{embedded?: boolean}> = observer(
  ({embedded = false}) => {
    const l10n = useContext(L10nContext);
    const theme = useTheme();
    const styles = createStyles(theme);
    const navigation = useNavigation<any>();
    const [running, setRunning] = useState(false);

    const [installed, setInstalled] = useState<boolean>();
    const [changing, setChanging] = useState(false);
    const [notice, setNotice] = useState('');
    React.useEffect(() => {
      void checkMemoryPack().then(status => {
        setInstalled(status === 'ready');
        if (status === 'damaged')
          setNotice(
            'Memory search files failed verification. Download them again to repair search.',
          );
      });
    }, []);
    const changePack = async () => {
      setChanging(true);
      setNotice('');
      try {
        await setMemoryPackInstalled(!installed);
      } catch {
        setNotice(
          'Could not update memory search. Keyword search still works. Try again shortly.',
        );
      } finally {
        setInstalled((await checkMemoryPack()) === 'ready');
        setChanging(false);
      }
    };

    const runNow = async () => {
      setRunning(true);
      try {
        await memoryStore.runConsolidationNow();
      } finally {
        setRunning(false);
      }
    };

    return (
      <View testID="memory-card">
        <View style={styles.connectionContent}>
          {!embedded ? (
            <Text variant="titleMedium">{l10n.settings.memoryTitle}</Text>
          ) : null}
          <Text variant="bodyMedium" style={styles.textDescription}>
            {l10n.settings.memoryDescription}
          </Text>
          <View style={styles.settingItemContainer}>
            <Text style={styles.textLabel}>Find related memories</Text>
            <Text style={styles.textDescription}>
              Find English notes even when the wording differs. MiniLM runs on
              this device for Notebook search, related items and recent memories
              in local chats.
            </Text>
            <Button
              mode="outlined"
              loading={changing}
              disabled={changing || installed === undefined}
              onPress={changePack}>
              {installed ? 'Remove memory search' : 'Download MiniLM · 23 MB'}
            </Button>
            {notice ? (
              <Text accessibilityRole="alert" style={styles.textDescription}>
                {notice}
              </Text>
            ) : null}
          </View>
          <View style={styles.settingItemContainer}>
            <LabeledSwitchRow
              testID="memory-cloud-chat-switch"
              label={l10n.settings.memoryCloudChat}
              description={l10n.settings.memoryCloudChatDescription}
              value={memoryStore.cloudChatMemoryEnabled}
              onValueChange={value =>
                memoryStore.setCloudChatMemoryEnabled(value)
              }
              style={styles.switchContainer}
              labelStyle={styles.textLabel}
              descriptionStyle={styles.textDescription}
            />
          </View>
          <View style={styles.settingItemContainer}>
            <LabeledSwitchRow
              testID="memory-consolidation-switch"
              label={l10n.settings.memoryConsolidation}
              description={l10n.settings.memoryConsolidationDescription}
              value={memoryStore.consolidationEnabled}
              onValueChange={value =>
                memoryStore.setConsolidationEnabled(value)
              }
              style={styles.switchContainer}
              labelStyle={styles.textLabel}
              descriptionStyle={styles.textDescription}
            />
          </View>
          <View style={styles.settingItemContainer}>
            <LabeledSwitchRow
              testID="memory-cloud-consolidation-switch"
              label={l10n.settings.memoryCloudConsolidation}
              description={l10n.settings.memoryCloudConsolidationDescription}
              value={memoryStore.cloudConsolidationEnabled}
              onValueChange={value =>
                memoryStore.setCloudConsolidationEnabled(value)
              }
              style={styles.switchContainer}
              labelStyle={styles.textLabel}
              descriptionStyle={styles.textDescription}
            />
          </View>
          <Text variant="labelSmall" style={styles.textDescription}>
            {memoryStore.localModelNote}
          </Text>
          {memoryStore.lastConsolidationNote ? (
            <Text variant="labelSmall" style={styles.textDescription}>
              {memoryStore.lastConsolidationNote}
            </Text>
          ) : (
            <Text variant="labelSmall" style={styles.textDescription}>
              {l10n.settings.memoryNeverRun}
            </Text>
          )}
          <View style={styles.settingItemContainer}>
            <View style={layoutStyles.actions}>
              <Button
                testID="memory-open-memories-button"
                mode="outlined"
                onPress={() => navigation.navigate(ROUTES.MEMORIES)}>
                {l10n.settings.memoryOpenMemories}
              </Button>
              <Button
                testID="memory-consolidate-now-button"
                mode="outlined"
                loading={running}
                disabled={running || memoryStore.isConsolidating}
                onPress={() => {
                  void runNow();
                }}>
                {l10n.settings.memoryConsolidateNow}
              </Button>
            </View>
          </View>
        </View>
      </View>
    );
  },
);

const layoutStyles = StyleSheet.create({
  actions: {flexDirection: 'row', gap: 8},
});
