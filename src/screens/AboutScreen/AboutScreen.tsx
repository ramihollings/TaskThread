import React, {useState, useContext} from 'react';
import {View, TouchableOpacity, Alert, Linking} from 'react-native';

import DeviceInfo from 'react-native-device-info';
import Clipboard from '@react-native-clipboard/clipboard';
import {Text, Button, SegmentedButtons} from 'react-native-paper';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BuildInfo} from 'llama.rn';

import {submitFeedback} from '../../api/feedback';
import {publicLegal, publishedLegalUrl} from '../../config/publicLegal';

import {CopyIcon} from '../../assets/icons';

import {Sheet, TextInput} from '../../components';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {useTheme} from '../../hooks';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {SettingsGroup} from '../SettingsScreen/SettingsGroup';
import {createStyles} from './styles';
import {OpenSourceNotices} from './OpenSourceNotices';
import {L10nContext} from '../../utils';
import {uiStore} from '../../store';
import {
  getLastStartupStage,
  getPreviousStartupStage,
} from '../../services/startupDiagnostic';

// This child only mounts the first time someone opens the disclosure.
function BuildDetails({build}: {build: string}) {
  const styles = createStyles(useTheme());
  const [startupStages, setStartupStages] = React.useState<{
    current: string | null;
    previous: string | null;
  }>({current: null, previous: null});

  React.useEffect(() => {
    let mounted = true;
    void Promise.all([getLastStartupStage(), getPreviousStartupStage()]).then(
      ([current, previous]) => {
        if (mounted) {
          setStartupStages({
            current: current?.stage ?? null,
            previous: previous?.stage ?? null,
          });
        }
      },
    );
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <View style={styles.details}>
      <Text selectable style={styles.detail}>
        Build {build}
      </Text>
      <Text selectable style={styles.detail}>
        llama.cpp {BuildInfo.number} ({BuildInfo.commit.substring(0, 7)})
      </Text>
      {startupStages.current && (
        <Text
          selectable
          testID="about-startup-stage-current"
          style={styles.detail}>
          Current launch · {startupStages.current}
        </Text>
      )}
      {startupStages.previous && (
        <Text
          selectable
          testID="about-startup-stage-previous"
          style={styles.detail}>
          Previous launch · {startupStages.previous}
        </Text>
      )}
    </View>
  );
}

export const AboutScreen: React.FC = () => {
  const theme = useTheme();
  const styles = createStyles(theme);
  const l10n = useContext(L10nContext);
  const [showFeedback, setShowFeedback] = useState(false);
  const [{version, build}] = useState(() => ({
    version: DeviceInfo.getVersion(),
    build: DeviceInfo.getBuildNumber(),
  }));
  const canSubmitFeedback = !!publicLegal.reporting.endpoint;
  const [useCase, setUseCase] = useState('');
  const [featureRequests, setFeatureRequests] = useState('');
  const [generalFeedback, setGeneralFeedback] = useState('');
  const [usageFrequency, setUsageFrequency] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const copyVersionToClipboard = () => {
    const versionString = `Version ${version} (${build})`;
    Clipboard.setString(versionString);
    Alert.alert(
      l10n.about.versionCopiedTitle,
      l10n.about.versionCopiedDescription,
    );
  };

  const handleSubmit = async () => {
    if (
      ![useCase, featureRequests, generalFeedback].some(value => value.trim())
    ) {
      Alert.alert(l10n.feedback.validation.required);
      return;
    }

    setIsSubmitting(true);
    try {
      await submitFeedback({
        useCase,
        featureRequests,
        generalFeedback,
        usageFrequency,
      });
      Alert.alert('Success', l10n.feedback.success);
      setShowFeedback(false);
      // Clear form
      setUseCase('');
      setFeatureRequests('');
      setGeneralFeedback('');
      setUsageFrequency('');
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : l10n.feedback.error.general;
      Alert.alert('Error', errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ThreadPage
        title="Task Thread"
        leading={<ThreadAvatar size={48} paused testID="about-thread-avatar" />}
        action={
          <TouchableOpacity
            style={styles.versionButton}
            onPress={copyVersionToClipboard}
            accessibilityRole="button"
            accessibilityLabel="Copy app version"
            accessibilityValue={{text: version}}>
            <Text style={styles.versionText}>v{version}</Text>
            <CopyIcon
              width={16}
              height={16}
              stroke={theme.colors.textSecondary}
            />
          </TouchableOpacity>
        }>
        <ThreadSection style={styles.links}>
          <WorkspaceLink
            title={l10n.about.showIntroButton}
            icon="play-circle-outline"
            description=""
            onPress={() => uiStore.replayOnboarding()}
          />
          {canSubmitFeedback && (
            <WorkspaceLink
              title={l10n.feedback.shareThoughtsButton}
              icon="message-outline"
              description=""
              onPress={() => setShowFeedback(true)}
            />
          )}
          <WorkspaceLink
            icon="email-outline"
            title={
              canSubmitFeedback ? 'Email support' : 'Email support & feedback'
            }
            description={
              'Privacy and content reports · ' + publicLegal.contactEmail
            }
            onPress={() => {
              void Linking.openURL('mailto:' + publicLegal.contactEmail).catch(
                () =>
                  Alert.alert('Email unavailable', publicLegal.contactEmail),
              );
            }}
          />
        </ThreadSection>

        <ThreadSection style={styles.links} index={1}>
          <WorkspaceLink
            icon="github"
            title={l10n.about.githubButton}
            description=""
            onPress={() => {
              const url = 'https://github.com/ramihollings/TaskThread';
              void Linking.openURL(url).catch(() =>
                Alert.alert('Unable to open GitHub', url),
              );
            }}
          />
          <OpenSourceNotices />
          <WorkspaceLink
            icon="web"
            title={publicLegal.publisher}
            description=""
            onPress={() => {
              void Linking.openURL(publicLegal.website).catch(() =>
                Alert.alert('Unable to open website', publicLegal.website),
              );
            }}
          />
        </ThreadSection>

        <SettingsGroup title="Build & diagnostics" query="" keywords="">
          <BuildDetails build={build} />
        </SettingsGroup>

        <View style={styles.legalRow}>
          <Button
            mode="text"
            onPress={() => {
              const url = publishedLegalUrl(publicLegal.privacyUrl);
              if (url) {
                void Linking.openURL(url).catch(() =>
                  Alert.alert(
                    'Unable to open privacy policy',
                    publicLegal.contactEmail,
                  ),
                );
              } else {
                Alert.alert(
                  l10n.about.privacyPolicy,
                  'Draft — not yet published. For privacy questions, contact ' +
                    publicLegal.contactEmail,
                );
              }
            }}>
            {l10n.about.privacyPolicy}
          </Button>
          <Button
            mode="text"
            onPress={() => {
              const url = publishedLegalUrl(publicLegal.termsUrl);
              if (url) {
                void Linking.openURL(url).catch(() =>
                  Alert.alert('Unable to open terms', publicLegal.contactEmail),
                );
              } else {
                Alert.alert(
                  l10n.about.termsOfService,
                  'Not yet published. Contact ' + publicLegal.contactEmail,
                );
              }
            }}>
            {l10n.about.termsOfService}
          </Button>
        </View>
      </ThreadPage>

      {showFeedback && canSubmitFeedback && (
        <Sheet
          title={l10n.feedback.title}
          isVisible={showFeedback}
          displayFullHeight
          onClose={() => setShowFeedback(false)}>
          <Sheet.ScrollView contentContainerStyle={styles.feedbackForm}>
            <View style={styles.field}>
              <Text style={styles.label}>{l10n.feedback.useCase.label}</Text>
              <TextInput
                accessibilityLabel={l10n.feedback.useCase.label}
                defaultValue={useCase}
                onChangeText={setUseCase}
                placeholder={l10n.feedback.useCase.placeholder}
                multiline
                numberOfLines={4}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>
                {l10n.feedback.featureRequests.label}
              </Text>
              <TextInput
                accessibilityLabel={l10n.feedback.featureRequests.label}
                defaultValue={featureRequests}
                onChangeText={setFeatureRequests}
                placeholder={l10n.feedback.featureRequests.placeholder}
                multiline
                numberOfLines={4}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>
                {l10n.feedback.generalFeedback.label}
              </Text>
              <TextInput
                accessibilityLabel={l10n.feedback.generalFeedback.label}
                defaultValue={generalFeedback}
                onChangeText={setGeneralFeedback}
                placeholder={l10n.feedback.generalFeedback.placeholder}
                multiline
                numberOfLines={4}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>
                {l10n.feedback.usageFrequency.label}
              </Text>
              <SegmentedButtons
                value={usageFrequency}
                onValueChange={setUsageFrequency}
                buttons={[
                  {
                    value: 'daily',
                    label: l10n.feedback.usageFrequency.options.daily,
                  },
                  {
                    value: 'weekly',
                    label: l10n.feedback.usageFrequency.options.weekly,
                  },
                  {
                    value: 'monthly',
                    label: l10n.feedback.usageFrequency.options.monthly,
                  },
                  {
                    value: 'rarely',
                    label: l10n.feedback.usageFrequency.options.rarely,
                  },
                ]}
                style={styles.segmentedButtons}
              />
            </View>
          </Sheet.ScrollView>
          <Sheet.Actions>
            <View style={styles.secondaryButtons}>
              <Button mode="text" onPress={() => setShowFeedback(false)}>
                {l10n.common.cancel}
              </Button>
            </View>
            <Button
              mode="contained"
              onPress={handleSubmit}
              loading={isSubmitting}
              disabled={isSubmitting}>
              {l10n.feedback.submit}
            </Button>
          </Sheet.Actions>
        </Sheet>
      )}
    </SafeAreaView>
  );
};
