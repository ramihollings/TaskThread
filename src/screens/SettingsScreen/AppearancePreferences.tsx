import React, {useContext} from 'react';
import {Platform, View} from 'react-native';
import {Text} from 'react-native-paper';
import {observer} from 'mobx-react-lite';
import {
  GlobeIcon,
  MoonIcon,
  VolumeOnIcon,
  CpuChipIcon,
} from '../../assets/icons';
import {Divider, LanguageSelector} from '../../components';
import {LabeledSwitchRow} from '../../components/ui';
import {ThreadSection} from '../../components/ThreadScaffold';
import {useTheme} from '../../hooks';
import {ttsStore, uiStore} from '../../store';
import {L10nContext} from '../../utils';
import {createStyles} from './styles';

export const AppearancePreferences = observer(() => {
  const l10n = useContext(L10nContext);
  const theme = useTheme();
  const styles = createStyles(theme);
  return (
    <ThreadSection>
      <View style={styles.settingItemContainer}>
        {/* Language Selection */}
        <View style={styles.switchContainer}>
          <View style={styles.textContainer}>
            <View style={styles.labelWithIconContainer}>
              <GlobeIcon
                width={20}
                height={20}
                style={styles.settingIcon}
                stroke={theme.colors.onSurface}
              />
              <Text variant="titleMedium" style={styles.textLabel}>
                {l10n.settings.language}
              </Text>
            </View>
          </View>
          <LanguageSelector />
        </View>
        <Divider />
        {/* Dark Mode */}
        <LabeledSwitchRow
          testID="dark-mode-switch"
          label={l10n.settings.darkMode}
          leading={
            <MoonIcon
              width={20}
              height={20}
              style={styles.settingIcon}
              stroke={theme.colors.onSurface}
            />
          }
          value={uiStore.colorScheme === 'dark'}
          onValueChange={value =>
            uiStore.setColorScheme(value ? 'dark' : 'light')
          }
          style={styles.switchContainer}
          labelStyle={styles.textLabel}
        />
        <Divider />
        {/* Text-to-speech availability toggle */}
        <LabeledSwitchRow
          testID="tts-availability-switch"
          label={l10n.settings.ttsAvailability}
          description={l10n.settings.ttsAvailabilityDescription}
          extraDescription={
            !ttsStore.deviceMeetsMemory
              ? l10n.settings.ttsAvailabilityLowMemoryWarning
              : undefined
          }
          leading={
            <VolumeOnIcon
              width={20}
              height={20}
              style={styles.settingIcon}
              stroke={theme.colors.onSurface}
            />
          }
          value={ttsStore.userTTSOverride ?? ttsStore.deviceMeetsMemory}
          onValueChange={value => ttsStore.setUserTTSOverride(value)}
          style={styles.switchContainer}
          labelStyle={styles.textLabel}
          descriptionStyle={styles.textDescription}
        />
        {/* Display Memory Usage (iOS only) */}
        {Platform.OS === 'ios' && (
          <>
            <Divider />
            <LabeledSwitchRow
              testID="display-memory-usage-switch"
              label={l10n.settings.displayMemoryUsage}
              description={l10n.settings.displayMemoryUsageDescription}
              leading={
                <CpuChipIcon
                  width={20}
                  height={20}
                  style={styles.settingIcon}
                  stroke={theme.colors.onSurface}
                />
              }
              value={uiStore.displayMemUsage}
              onValueChange={value => uiStore.setDisplayMemUsage(value)}
              style={styles.switchContainer}
              labelStyle={styles.textLabel}
              descriptionStyle={styles.textDescription}
            />
          </>
        )}
        <Divider />
        <LabeledSwitchRow
          label="Daily briefings on this phone"
          description="See your priorities from 8 am and a recap from 6 pm on Home. Works offline."
          value={uiStore.localBriefings}
          onValueChange={value => uiStore.setLocalBriefings(value)}
          style={styles.switchContainer}
          labelStyle={styles.textLabel}
          descriptionStyle={styles.textDescription}
        />
      </View>
    </ThreadSection>
  );
});
