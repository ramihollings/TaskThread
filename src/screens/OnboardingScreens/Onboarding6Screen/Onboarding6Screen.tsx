import {Button} from 'react-native-paper';
import React, {useEffect, useState} from 'react';
import {Text, View} from 'react-native';
import {observer} from 'mobx-react';

import {modelStore, uiStore} from '../../../store';
import {useTheme} from '../../../hooks';
import {resolvePalForTopic} from '../../../store/onboarding/onboardingPals';
import {OnboardingScaffold} from '../components/OnboardingScaffold';
import {OnboardingBottomBar} from '../components/OnboardingBottomBar';
import {ItalicAccentTitle} from '../components/ItalicAccentTitle';
import {DeviceInfoChip} from '../components/DeviceInfoChip';
import {ModelRadioGroup, type ModelOption} from '../components/ModelRadioGroup';
import {
  useThreadAvatarConfig,
  ThreadAvatar,
} from '../../../components/ThreadAvatar';
import {useOnboardingHandlers} from '../useOnboardingHandlers';
import {createStyles} from './styles';
import {getOnboardingModelOptions} from '../../../services/deviceRules/recommendations';

const formatSize = (bytes: number | undefined): string => {
  if (!bytes || bytes <= 0) {
    return '';
  }
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) {
    return `${gb.toFixed(1)} GB`;
  }
  return `${Math.round(bytes / (1024 * 1024))} MB`;
};

export const Onboarding6Screen: React.FC = observer(() => {
  const {l10n, goBack, finish, isFinishing} = useOnboardingHandlers(6);
  const theme = useTheme();
  const styles = createStyles(theme);
  const t = l10n.onboarding;
  const topic = uiStore.onboardingState.selectedTopic;
  const pal = resolvePalForTopic(topic);
  const selectedId = uiStore.onboardingState.selectedModelId;

  const choices = getOnboardingModelOptions(
    modelStore.recommendedModels ?? modelStore.models,
    topic,
  );
  const choiceKey = choices.map(choice => choice.model.id).join('|');
  useEffect(() => {
    if (!choices.some(choice => choice.model.id === selectedId)) {
      const recommended = choices.find(choice => choice.recommended);
      if (recommended) {
        uiStore.setOnboardingModelId(recommended.model.id);
      }
    }
    // Catalog hydration may finish after this screen first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choiceKey, selectedId]);

  const pickedEntry = choices.find(
    choice => choice.model.id === selectedId,
  )?.model;
  const canFinish = !!pickedEntry && !isFinishing;
  const isDownloaded = (id: string): boolean =>
    !!modelStore.models.find(m => m.id === id)?.isDownloaded;
  const options: ModelOption[] = choices.map(
    ({model, recommended, label, reason}) => ({
      id: model.id,
      title: label,
      subtitle: [
        model.name,
        formatSize(model.size),
        reason,
        model.isDownloaded ? t.screen6.downloaded : '',
      ]
        .filter(Boolean)
        .join(' · '),
      recommended,
    }),
  );
  const pickedDownloaded = selectedId ? isDownloaded(selectedId) : false;
  const sizeLabel = formatSize(pickedEntry?.size);
  const palBody = t.screen6.pal[pal.key].body;
  const primaryLabel = pickedDownloaded
    ? t.screen6.useTemplate.replace('{{name}}', pal.name)
    : sizeLabel
      ? t.screen6.ctaTemplate
          .replace('{{name}}', pal.name)
          .replace('{{size}}', sizeLabel)
      : t.screen6.cta.replace('{{name}}', pal.name);
  const [details, setDetails] = useState(false);
  const {config: avatarConfig} = useThreadAvatarConfig();
  return (
    <OnboardingScaffold
      step={6}
      layout="top"
      content={
        <>
          <View style={styles.header}>
            <ThreadAvatar size={96} config={avatarConfig} paused />
            <ItalicAccentTitle title={pal.name} align="center" />
            <Text style={styles.palBody}>{palBody}</Text>
          </View>
          <View style={styles.options}>
            <Text style={styles.subtitle}>
              {pickedEntry
                ? pickedDownloaded
                  ? 'Ready on this phone.'
                  : 'Download ' +
                    sizeLabel +
                    ' once for private, offline replies.'
                : 'Preparing recommendations for this device…'}
            </Text>
            {!!choices.length && (
              <Button
                onPress={() => setDetails(!details)}
                accessibilityState={{expanded: details}}>
                {details ? 'Hide download options' : 'Review download options'}
              </Button>
            )}
            {details && (
              <>
                <DeviceInfoChip
                  ramSuffix={t.screen6.deviceRamSuffix}
                  freeSuffix={t.screen6.deviceFreeSuffix}
                />
                <ModelRadioGroup
                  options={options}
                  selectedId={selectedId}
                  recommendedBadgeLabel={t.screen6.recommended}
                  onSelect={id => uiStore.setOnboardingModelId(id)}
                />
              </>
            )}
            {!pickedDownloaded && (
              <Button
                disabled={isFinishing}
                onPress={() => {
                  uiStore.setOnboardingModelId(null);
                  void finish();
                }}>
                Set up later
              </Button>
            )}
          </View>
        </>
      }
      bottomBar={
        <OnboardingBottomBar
          primaryLabel={primaryLabel}
          primaryGlyph={pickedDownloaded ? 'arrow-right' : 'download'}
          primaryGlyphPosition={pickedDownloaded ? 'trailing' : 'leading'}
          primaryDisabled={!canFinish}
          onPrimary={finish}
          onBack={goBack}
          backAccessibilityLabel={t.back}
        />
      }
    />
  );
});
