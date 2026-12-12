import React, {useContext, useEffect} from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {observer} from 'mobx-react-lite';
import {chatSessionStore} from '../../store/ChatSessionStore';
import {useStatusAnnouncement, useTheme} from '../../hooks';
import {L10nContext} from '../../utils';
import {AccessibleActivityIndicator} from '../AccessibleActivityIndicator';

export const DatabaseMigration = observer(() => {
  const theme = useTheme();
  const l10n = useContext(L10nContext);
  const {announce, reset} = useStatusAnnouncement();
  const isMigrating = chatSessionStore.isMigrating;
  const migrationLabel = l10n.accessibility.upgradingDatabase;

  useEffect(() => {
    if (isMigrating) {
      announce(migrationLabel, {priority: 'assertive', iosOnly: true});
    } else {
      reset();
    }
  }, [isMigrating, migrationLabel, announce, reset]);

  if (!isMigrating) {
    return null;
  }

  return (
    <View
      testID="database-migration-overlay"
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[styles.container, {backgroundColor: theme.colors.background}]}>
      <AccessibleActivityIndicator
        size="large"
        color={theme.colors.primary}
        accessibilityLabel={migrationLabel}
      />
      <Text style={[styles.text, {color: theme.colors.text}]}>
        Upgrading database...
      </Text>
      <Text style={[styles.subText, {color: theme.colors.textSecondary}]}>
        Please don't close the app. This may take a moment.
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  text: {
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 16,
  },
  subText: {
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
});
