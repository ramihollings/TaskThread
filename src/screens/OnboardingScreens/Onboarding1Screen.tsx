import React, {useState} from 'react';
import {View, StyleSheet, Keyboard} from 'react-native';
import {Text} from 'react-native-paper';
import {observer} from 'mobx-react';
import {OnboardingScaffold} from './components/OnboardingScaffold';
import {OnboardingContent} from './components/OnboardingContent';
import {ItalicAccentTitle} from './components/ItalicAccentTitle';
import {HighlightText} from './components/HighlightText';
import {useOnboardingHandlers} from './useOnboardingHandlers';
import {ThreadIllustration} from './illustrations/ThreadIllustration';
import {tutorialStore} from '../Tutorial/tutorialStore';
import {IntakeButton} from '../IntakeButton';
import {SuprButton, SuprInput} from '../../components/SuprSurface';

export const Onboarding1Screen: React.FC = observer(() => {
  const {l10n, next, skip} = useOnboardingHandlers(1);
  const [draft, edit] = useState('');
  const t = l10n.onboarding.screen1;
  const writing = !!draft.trim();
  const start = () => {
    Keyboard.dismiss();
    tutorialStore.dismissTutorial();
    skip();
  };
  return (
    <OnboardingScaffold
      step={1}
      illustration={
        <ThreadIllustration
          scene="welcome"
          preview={writing}
          avatarTestID="onboarding-1-thread-avatar"
        />
      }
      content={
        <>
          <OnboardingContent
            eyebrow={t.eyebrow}
            title={<ItalicAccentTitle title={t.title} accent={t.titleAccent} />}
            body={<HighlightText body={t.body} phrases={[]} />}
          />
          <View style={styles.field}>
            <SuprInput
              multiline
              value={draft}
              testID="first-knot"
              onChangeText={edit}
              accessibilityLabel={t.prompt}
              placeholder={t.prompt}
              inputStyle={styles.input}
            />
            <IntakeButton draft={draft} onSaved={start} />
            {draft.trim().length > 4000 && (
              <Text accessibilityRole="alert">
                {draft.trim().length} / 4,000
              </Text>
            )}
          </View>
        </>
      }
      bottomBar={
        <View style={styles.actions}>
          {!writing && (
            <SuprButton
              size="lg"
              shape="pill"
              testID="onboarding-skip"
              onPress={start}>
              {t.privateStart}
            </SuprButton>
          )}
          {!writing && (
            <SuprButton
              variant="ghost"
              testID="onboarding-primary"
              onPress={next}>
              {t.cta}
            </SuprButton>
          )}
        </View>
      }
    />
  );
});
const styles = StyleSheet.create({
  field: {width: '100%', gap: 6},
  input: {
    minHeight: 86,
    maxHeight: 142,
    fontSize: 17,
    lineHeight: 24,
    borderRadius: 22,
  },
  actions: {paddingHorizontal: 24, paddingBottom: 12, gap: 4},
});
