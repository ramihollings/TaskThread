import React, {useContext, useState} from 'react';
import {Modal, Pressable, ScrollView, Text, View} from 'react-native';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';

import {useTheme} from '../../hooks';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {L10nContext} from '../../utils';
import {ROUTES} from '../../utils/navigationConstants';
import {tutorialStore} from './tutorialStore';
import {TUTORIAL_STEPS} from './tutorialSteps';
import {createStyles} from './styles';

/**
 * First-run interactive tutorial. Mounted once, in App.tsx's SwitchPoint
 * next to the drawer — so it only ever appears after onboarding has
 * completed (the SwitchPoint renders the drawer branch only then) and
 * it sits above the chat the user lands on.
 *
 * - Triggers: first launch after onboarding, while
 *   `tutorialStore.hasDismissedTutorial` is false. The flag is
 *   persisted, so a dismissed tutorial never re-appears.
 * - Dismisses: the visible Skip button on any step, or the last step's
 *   "Open the help centre" button (which also navigates to the
 *   knowledge base). Android back button dismisses too.
 * - Suppressed in E2E runs (__E2E__) so the overlay cannot cover the
 *   automation screens.
 * - Help link: the last step navigates to the hidden Knowledge Base
 *   drawer screen with the 'getting-started' article open:
 *   navigation.navigate(ROUTES.KNOWLEDGE_BASE, {articleId}).
 * - A scrollable guided card keeps the avatar, copy, progress, and both
 *   actions reachable on small screens and with large text.
 */
export const TutorialHost: React.FC = observer(() => {
  const navigation = useNavigation<any>();
  const theme = useTheme();
  const styles = createStyles(theme);
  const l10n = useContext(L10nContext);
  const t = l10n.onboarding.tutorial;
  const [stepIndex, setStepIndex] = useState(0);

  if (__E2E__ || tutorialStore.hasDismissedTutorial) {
    return null;
  }

  const step = TUTORIAL_STEPS[stepIndex];
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;
  const copy = t.steps[step.id];
  const stepOf = t.stepOf
    .replace('{{current}}', String(stepIndex + 1))
    .replace('{{total}}', String(TUTORIAL_STEPS.length));

  const dismiss = () => {
    tutorialStore.dismissTutorial();
    setStepIndex(0);
  };

  const handlePrimary = () => {
    if (isLast) {
      // Help step: open the Knowledge Base at the getting-started
      // article, then dismiss so the tutorial never re-appears.
      navigation.navigate(ROUTES.KNOWLEDGE_BASE, {
        articleId: step.articleId,
      });
      dismiss();
      return;
    }
    setStepIndex(stepIndex + 1);
  };

  return (
    <Modal
      transparent
      visible
      animationType="fade"
      onRequestClose={dismiss}
      testID="tutorial-modal">
      <View style={styles.backdrop}>
        <ScrollView contentContainerStyle={styles.tutorialScroll}>
          <View style={styles.card} testID="tutorial-card">
            <View style={styles.avatarStage}>
              <ThreadAvatar size={112} paused />
            </View>
            <View style={styles.eyebrowRow}>
              <Text style={styles.eyebrow}>{t.eyebrow}</Text>
              <Text style={styles.stepOf}>{stepOf}</Text>
            </View>
            <Text style={styles.title}>{copy.title}</Text>
            <Text style={styles.body}>{copy.body}</Text>
            <View style={styles.dots}>
              {TUTORIAL_STEPS.map((s, i) => (
                <View
                  key={s.id}
                  style={[styles.dot, i === stepIndex && styles.dotActive]}
                />
              ))}
            </View>
            <Pressable
              testID={isLast ? 'tutorial-open-help' : 'tutorial-next'}
              accessibilityRole="button"
              accessibilityLabel={isLast ? t.openHelp : t.next}
              onPress={handlePrimary}
              style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>
                {isLast ? t.openHelp : t.next}
              </Text>
            </Pressable>
            <Pressable
              testID="tutorial-skip"
              accessibilityRole="button"
              accessibilityLabel={t.skip}
              onPress={dismiss}
              style={styles.skipButton}>
              <Text style={styles.skipButtonText}>{t.skip}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
});
