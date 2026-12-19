import React, {useState} from 'react';
import {KnowledgeExamples} from '../ThreadHome/KnowledgeExamples';
import {View, StyleSheet} from 'react-native';
import {Button} from 'react-native-paper';
import {observer} from 'mobx-react';
import {OnboardingScaffold} from './components/OnboardingScaffold';
import {OnboardingContent} from './components/OnboardingContent';
import {ItalicAccentTitle} from './components/ItalicAccentTitle';
import {HighlightText} from './components/HighlightText';
import {useOnboardingHandlers} from './useOnboardingHandlers';
import {ThreadIllustration} from './illustrations/ThreadIllustration';
import {tutorialStore} from '../Tutorial/tutorialStore';

export const Onboarding1Screen: React.FC = observer(() => {
  const {l10n, next, skip} = useOnboardingHandlers(1);
  const [trying, show] = useState(false);
  const t = l10n.onboarding.screen1;
  return (
    <OnboardingScaffold
      step={1}
      illustration={
        <ThreadIllustration
          scene="welcome"
          preview={trying}
          avatarTestID="onboarding-1-thread-avatar"
        />
      }
      content={
        <>
          {!trying && (
            <OnboardingContent
              eyebrow={t.eyebrow}
              title={
                <ItalicAccentTitle title={t.title} accent={t.titleAccent} />
              }
              body={<HighlightText body={t.body} phrases={[]} />}
            />
          )}
          <KnowledgeExamples onChange={show} />
        </>
      }
      bottomBar={
        <View style={styles.actions}>
          <Button
            mode="contained"
            contentStyle={styles.action}
            testID="onboarding-skip"
            onPress={() => {
              tutorialStore.dismissTutorial();
              skip();
            }}>
            {t.privateStart}
          </Button>
          <Button mode="text" testID="onboarding-primary" onPress={next}>
            {t.cta}
          </Button>
        </View>
      }
    />
  );
});

const styles = StyleSheet.create({
  actions: {paddingHorizontal: 24, paddingBottom: 12, gap: 4},
  action: {minHeight: 52},
});
