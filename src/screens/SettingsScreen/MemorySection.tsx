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
import {Button, Switch, Text} from 'react-native-paper';

import {useTheme} from '../../hooks';
import {createStyles} from './styles';
import {L10nContext} from '../../utils';

// Direct import (not via the store index) — same module-cycle lesson as
// providerAuthStore: stores pulled in during the index's own evaluation
// can resolve to undefined through the index re-export.
import {memoryStore} from '../../store/MemoryStore';
import {ROUTES} from '../../utils/navigationConstants';

export const MemorySection: React.FC<{embedded?: boolean}> = observer(
  ({embedded = false}) => {
    const l10n = useContext(L10nContext);
    const theme = useTheme();
    const styles = createStyles(theme);
    const navigation = useNavigation<any>();
    const [running, setRunning] = useState(false);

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
            <View style={styles.switchContainer}>
              <View style={styles.textContainer}>
                <Text variant="titleMedium" style={styles.textLabel}>
                  {l10n.settings.memoryCloudChat}
                </Text>
                <Text variant="labelSmall" style={styles.textDescription}>
                  {l10n.settings.memoryCloudChatDescription}
                </Text>
              </View>
              <Switch
                testID="memory-cloud-chat-switch"
                value={memoryStore.cloudChatMemoryEnabled}
                onValueChange={value =>
                  memoryStore.setCloudChatMemoryEnabled(value)
                }
              />
            </View>
          </View>
          <View style={styles.settingItemContainer}>
            <View style={styles.switchContainer}>
              <View style={styles.textContainer}>
                <Text variant="titleMedium" style={styles.textLabel}>
                  {l10n.settings.memoryConsolidation}
                </Text>
                <Text variant="labelSmall" style={styles.textDescription}>
                  {l10n.settings.memoryConsolidationDescription}
                </Text>
              </View>
              <Switch
                testID="memory-consolidation-switch"
                value={memoryStore.consolidationEnabled}
                onValueChange={value =>
                  memoryStore.setConsolidationEnabled(value)
                }
              />
            </View>
          </View>
          <View style={styles.settingItemContainer}>
            <View style={styles.switchContainer}>
              <View style={styles.textContainer}>
                <Text variant="titleMedium" style={styles.textLabel}>
                  {l10n.settings.memoryCloudConsolidation}
                </Text>
                <Text variant="labelSmall" style={styles.textDescription}>
                  {l10n.settings.memoryCloudConsolidationDescription}
                </Text>
              </View>
              <Switch
                testID="memory-cloud-consolidation-switch"
                value={memoryStore.cloudConsolidationEnabled}
                onValueChange={value =>
                  memoryStore.setCloudConsolidationEnabled(value)
                }
              />
            </View>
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
