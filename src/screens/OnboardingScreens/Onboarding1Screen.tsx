import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {Button} from 'react-native-paper';
import {
  ThreadCustomizationSheet,
  useThreadAvatarConfig,
} from '../../components/ThreadAvatar';
import {observer} from 'mobx-react';

import {OnboardingScaffold} from './components/OnboardingScaffold';
import {OnboardingBottomBar} from './components/OnboardingBottomBar';
import {OnboardingContent} from './components/OnboardingContent';
import {ItalicAccentTitle} from './components/ItalicAccentTitle';
import {HighlightText} from './components/HighlightText';
import {useOnboardingHandlers} from './useOnboardingHandlers';
import {ThreadIllustration} from './illustrations/ThreadIllustration';

export const Onboarding1Screen: React.FC = observer(() => {
  const {l10n, next} = useOnboardingHandlers(1);
  const t = l10n.onboarding;
  const [personalizing, setPersonalizing] = useState(false);
  const {config, updateConfig} = useThreadAvatarConfig();
  return (
    <OnboardingScaffold
      step={1}
      illustration={
        <View style={layoutStyles.illustration}>
          <ThreadIllustration
            scene="welcome"
            avatarTestID="onboarding-1-thread-avatar"
          />
          <Button mode="outlined" onPress={() => setPersonalizing(true)}>
            Shape your Thread
          </Button>
          <ThreadCustomizationSheet
            visible={personalizing}
            config={config}
            onChange={updateConfig}
            onClose={() => setPersonalizing(false)}
          />
        </View>
      }
      content={
        <OnboardingContent
          eyebrow={t.screen1.eyebrow}
          title={
            <ItalicAccentTitle
              title={t.screen1.title}
              accent={t.screen1.titleAccent}
            />
          }
          body={<HighlightText body={t.screen1.body} phrases={[]} />}
        />
      }
      bottomBar={
        <OnboardingBottomBar
          primaryLabel={t.screen1.cta}
          onPrimary={next}
          showBack={false}
          backAccessibilityLabel={t.back}
        />
      }
    />
  );
});

const layoutStyles = StyleSheet.create({
  illustration: {alignItems: 'center', gap: 12},
});
