import React, {useContext, useEffect, useMemo, useState} from 'react';
import {View} from 'react-native';
import {Button, Text} from 'react-native-paper';
import {observer} from 'mobx-react';

import type {SupertonicLanguage} from '@pocketpalai/react-native-speech';

import {ChevronDownIcon} from '../../assets/icons';
import {Pressable} from '../ui/primitives/Pressable';
import {SearchableSelectSheet} from '../SearchableSelectSheet';
import {useTheme} from '../../hooks';
import {t} from '../../locales';
import type {EngineId, SupertonicSteps} from '../../services/tts';
import {ttsStore} from '../../store';
import {L10nContext} from '../../utils';

import {createStyles} from './styles';
import {VoiceAvatar} from './VoiceAvatar';

const engineChipKey = {
  kitten: 'engineChipKitten',
  kokoro: 'engineChipKokoro',
  supertonic: 'engineChipSupertonic',
  system: 'engineChipSystem',
} as const satisfies Record<EngineId, string>;

const QUALITY_STEPS = [1, 2, 3, 5, 10, 20];

/**
 * Compact "current voice" strip used as the header of the unified Voices
 * sheet. Renders nothing when no voice is set — the voices list itself is
 * the answer in that state. When the current voice is Supertonic, the
 * strip embeds an inline quality (steps) selector since quality is a
 * property of that voice.
 */
export const HeroRow: React.FC = observer(() => {
  const theme = useTheme();
  const l10n = useContext(L10nContext);
  const styles = createStyles(theme);
  const [languageSheetOpen, setLanguageSheetOpen] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // "Auto" (na) first, then the 31 languages sorted by display name. An
  // out-of-union persisted code isn't listed; the trigger then shows the
  // "Auto" label fallback without rewriting the stored value.
  const languageOptions = useMemo(() => {
    const names = l10n.voiceAndSpeech.supertonicLanguageNames;
    const languages = (Object.keys(names) as Array<keyof typeof names>)
      .map(code => ({value: code, label: names[code]}))
      .sort((a, b) => a.label.localeCompare(b.label));
    return [
      {value: 'na', label: l10n.voiceAndSpeech.supertonicLanguageAuto},
      ...languages,
    ];
  }, [l10n]);

  const current = ttsStore.currentVoice;
  useEffect(() => setPreviewError(null), [current?.id, current?.engine]);
  if (!current) {
    return null;
  }

  const isPreviewing = ttsStore.isPreviewingVoice(current);

  const handlePreviewToggle = () => {
    setPreviewError(null);
    if (isPreviewing) {
      ttsStore.stop().catch(err => {
        setPreviewError(
          err instanceof Error
            ? err.message
            : 'Voice playback could not stop. Try again.',
        );
      });
    } else {
      ttsStore.preview(current).catch(err => {
        setPreviewError(
          err instanceof Error
            ? err.message
            : 'Voice preview could not start. Try again.',
        );
      });
    }
  };

  const showSupertonicQuality =
    current.engine === 'supertonic' &&
    ttsStore.supertonicDownloadState === 'ready';

  const selectedLanguage = languageOptions.find(
    o => o.value === ttsStore.supertonicLanguage,
  );
  const languageTriggerLabel =
    selectedLanguage?.label ?? l10n.voiceAndSpeech.supertonicLanguageAuto;

  const subtitleParts = [
    l10n.voiceAndSpeech[engineChipKey[current.engine]],
    showSupertonicQuality
      ? t(l10n.voiceAndSpeech.stepsCount, {steps: ttsStore.supertonicSteps})
      : null,
  ].filter(Boolean);

  return (
    <View style={styles.heroRow} testID="tts-hero-row">
      <Text style={styles.heroEyebrow}>THE VOICE OF YOUR THREAD</Text>
      <View style={styles.heroRowBody}>
        <View style={styles.heroAvatarWrap}>
          <VoiceAvatar
            voice={current}
            size={76}
            active={isPreviewing && ttsStore.isSetupSheetOpen}
          />
        </View>
        <View style={styles.heroRowMain}>
          <Text style={styles.heroRowName} testID="tts-hero-voice-name">
            {current.name}
          </Text>
          <Text style={styles.heroSubtitle}>{subtitleParts.join('  ·  ')}</Text>
        </View>
        <Button
          icon={isPreviewing ? 'stop' : 'play'}
          mode="contained-tonal"
          onPress={handlePreviewToggle}
          accessibilityLabel={
            isPreviewing
              ? l10n.voiceAndSpeech.stopPreviewButton
              : l10n.voiceAndSpeech.previewButton
          }
          testID="tts-hero-preview-button"
          style={styles.heroPreviewButton}
          contentStyle={styles.minimumControl}>
          {isPreviewing
            ? l10n.voiceAndSpeech.stopPreviewButton
            : l10n.voiceAndSpeech.previewButton}
        </Button>
      </View>
      {previewError ? (
        <Text
          accessible
          accessibilityRole="alert"
          style={styles.engineGroupErrorText}>
          {previewError}
        </Text>
      ) : null}
      {showSupertonicQuality ? (
        <View style={styles.heroQualityBlock}>
          <Text style={styles.heroQualityLabel}>
            {l10n.voiceAndSpeech.supertonicStepsLabel}
          </Text>
          <View style={styles.qualityChoices} accessibilityRole="radiogroup">
            {QUALITY_STEPS.map(steps => (
              <Button
                key={steps}
                mode={
                  ttsStore.supertonicSteps === steps
                    ? 'contained-tonal'
                    : 'outlined'
                }
                accessibilityRole="radio"
                accessibilityLabel={`${steps} quality steps`}
                accessibilityState={{
                  checked: ttsStore.supertonicSteps === steps,
                }}
                onPress={() =>
                  ttsStore.setSupertonicSteps(steps as SupertonicSteps)
                }
                style={styles.qualityChoice}
                contentStyle={styles.minimumControl}>
                {steps}
              </Button>
            ))}
          </View>
          <View style={styles.heroLanguageWrap}>
            <Text style={styles.heroQualityLabel}>
              {l10n.voiceAndSpeech.supertonicLanguageLabel}
            </Text>
            <Pressable
              testID="tts-hero-language-picker"
              accessibilityRole="button"
              accessibilityLabel={l10n.voiceAndSpeech.supertonicLanguageLabel}
              onPress={() => setLanguageSheetOpen(true)}
              style={styles.heroLanguageTrigger}>
              <Text style={styles.heroLanguageTriggerLabel}>
                {languageTriggerLabel}
              </Text>
              <ChevronDownIcon
                width={18}
                height={18}
                stroke={theme.colors.onSurface}
              />
            </Pressable>
          </View>
        </View>
      ) : null}
      {showSupertonicQuality ? (
        <SearchableSelectSheet
          testID="tts-language-sheet"
          searchTestID="tts-language-search"
          optionTestIDPrefix="tts-language-option"
          isVisible={languageSheetOpen}
          onClose={() => setLanguageSheetOpen(false)}
          title={l10n.voiceAndSpeech.supertonicLanguageSheetTitle}
          searchPlaceholder={
            l10n.voiceAndSpeech.supertonicLanguageSearchPlaceholder
          }
          options={languageOptions}
          value={ttsStore.supertonicLanguage}
          onSelect={value =>
            ttsStore.setSupertonicLanguage(value as SupertonicLanguage)
          }
        />
      ) : null}
    </View>
  );
});
