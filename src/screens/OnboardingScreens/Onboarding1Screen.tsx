import React, {useRef, useState} from 'react';
import {View, StyleSheet, Keyboard} from 'react-native';
import {Button, Text} from 'react-native-paper';
import {observer} from 'mobx-react';
import {OnboardingScaffold} from './components/OnboardingScaffold';
import {OnboardingContent} from './components/OnboardingContent';
import {ItalicAccentTitle} from './components/ItalicAccentTitle';
import {HighlightText} from './components/HighlightText';
import {useOnboardingHandlers} from './useOnboardingHandlers';
import {ThreadIllustration} from './illustrations/ThreadIllustration';
import {tutorialStore} from '../Tutorial/tutorialStore';
import {interests} from '../../services/interests/store';
import {SuprInput} from '../../components/SuprSurface';
import {workspaceSyncStore} from '../../store/WorkspaceSyncStore';
import {threadHubStore} from '../../store/ThreadHubStore';

export const Onboarding1Screen: React.FC = observer(() => {
  const {l10n, next, skip} = useOnboardingHandlers(1);
  const [draft, edit] = useState('');
  const [error, fail] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const t = l10n.onboarding.screen1;
  const writing = !!draft.trim();
  const syncs =
    workspaceSyncStore.enabled &&
    workspaceSyncStore.includeInterests &&
    workspaceSyncStore.owner === threadHubStore.user?.uid;
  const start = async () => {
    if (lock.current) return;
    lock.current = true;
    if (writing) {
      setBusy(true);
      fail(false);
      try {
        await interests.capture(draft);
      } catch {
        fail(true);
        setBusy(false);
        lock.current = false;
        return;
      }
    }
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
              editable={!busy}
              onChangeText={value => {
                edit(value);
                fail(false);
              }}
              accessibilityLabel={t.prompt}
              placeholder={t.prompt}
              inputStyle={styles.input}
            />
            {writing && syncs && (
              <Text>
                Notebook sync is on. This note will sync with Firebase.
              </Text>
            )}
            {error && <Text accessibilityRole="alert">{t.failure}</Text>}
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
          <Button
            mode="contained"
            contentStyle={styles.action}
            disabled={busy || draft.trim().length > 4000}
            loading={busy}
            testID="onboarding-skip"
            onPress={start}>
            {writing ? t.save : t.privateStart}
          </Button>
          {!writing && (
            <Button mode="text" testID="onboarding-primary" onPress={next}>
              {t.cta}
            </Button>
          )}
        </View>
      }
    />
  );
});
const styles = StyleSheet.create({
  field: {width: '100%', gap: 6},
  input: {minHeight: 80, maxHeight: 142, fontSize: 16},
  actions: {paddingHorizontal: 24, paddingBottom: 12, gap: 4},
  action: {minHeight: 52},
});
