import React, {useState, useContext, useMemo} from 'react';
import {View, ScrollView, TouchableOpacity, Alert, Linking} from 'react-native';

import DeviceInfo from 'react-native-device-info';
import Clipboard from '@react-native-clipboard/clipboard';
import {Text, Button, SegmentedButtons} from 'react-native-paper';
import {SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import {BuildInfo} from 'llama.rn';

import {submitFeedback} from '../../api/feedback';
import {publicLegal, publishedLegalUrl} from '../../config/publicLegal';

import {CopyIcon, GithubIcon, ChevronRightIcon} from '../../assets/icons';

import {Sheet, TextInput} from '../../components';
import {
  DEFAULT_THREAD_AVATAR_CONFIG,
  ThreadAvatar,
} from '../../components/ThreadAvatar';
import {useTheme} from '../../hooks';
import {createStyles} from './styles';
import {L10nContext} from '../../utils';
import {uiStore} from '../../store';
import {
  getLastStartupStage,
  getPreviousStartupStage,
} from '../../services/startupDiagnostic';

const GithubButtonIcon = ({color}: {color: string}) => (
  <GithubIcon stroke={color} />
);

const ChevronRightButtonIcon = ({color}: {color: string}) => (
  <ChevronRightIcon stroke={color} />
);

export const AboutScreen: React.FC = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const styles = createStyles(theme, insets);
  const l10n = useContext(L10nContext);
  const [showFeedback, setShowFeedback] = useState(false);
  const avatarConfig = useMemo(
    () => ({
      ...DEFAULT_THREAD_AVATAR_CONFIG,
      baseColor: theme.colors.champagne,
    }),
    [theme.colors.champagne],
  );

  const [appInfo, setAppInfo] = React.useState({
    version: '',
    build: '',
  });

  // Startup diagnostic read-back: how far this launch got, and how far
  // the previous launch got before it ended (a crash freezes the previous
  // value at the last stage reached). Shown below so the user can report
  // it if the app crashes again.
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

  const [useCase, setUseCase] = useState('');
  const [featureRequests, setFeatureRequests] = useState('');
  const [generalFeedback, setGeneralFeedback] = useState('');
  const [usageFrequency, setUsageFrequency] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  React.useEffect(() => {
    const version = DeviceInfo.getVersion();
    const buildNumber = DeviceInfo.getBuildNumber();
    setAppInfo({
      version,
      build: buildNumber,
    });
  }, []);

  const copyVersionToClipboard = () => {
    const versionString = `Version ${appInfo.version} (${appInfo.build})`;
    Clipboard.setString(versionString);
    Alert.alert(
      l10n.about.versionCopiedTitle,
      l10n.about.versionCopiedDescription,
    );
  };

  const handleSubmit = async () => {
    if (!useCase && !featureRequests && !generalFeedback) {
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
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={styles.headerContent}>
              <ThreadAvatar
                size={128}
                config={avatarConfig}
                paused
                testID="about-thread-avatar"
              />
              <Text variant="titleLarge" style={styles.title}>
                Task Thread
              </Text>
              <Text
                variant="bodyMedium"
                style={[styles.description, styles.heroDescription]}>
                {l10n.about.description}
              </Text>
              <View style={styles.versionContainer}>
                <TouchableOpacity
                  style={styles.versionButton}
                  onPress={copyVersionToClipboard}>
                  <Text style={styles.versionText}>
                    v{appInfo.version} ({appInfo.build})
                  </Text>
                  <CopyIcon
                    width={16}
                    height={16}
                    stroke={theme.colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>
              <Text style={styles.llamaBuildText}>
                llama.cpp {BuildInfo.number} ({BuildInfo.commit.substring(0, 7)}
                )
              </Text>
              {startupStages.current ? (
                <Text
                  testID="about-startup-stage-current"
                  style={styles.startupStageText}>
                  This launch reached: {startupStages.current}
                </Text>
              ) : null}
              {startupStages.previous ? (
                <Text
                  testID="about-startup-stage-previous"
                  style={styles.startupStageText}>
                  Last launch reached: {startupStages.previous}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{l10n.about.supportProject}</Text>
            <Text variant="bodyMedium" style={styles.description}>
              {l10n.about.supportProjectDescription}
            </Text>
            <Button
              mode="outlined"
              onPress={() =>
                Linking.openURL('https://github.com/ramihollings/TaskThread')
              }
              style={styles.actionButton}
              icon={GithubButtonIcon}>
              {l10n.about.githubButton}
            </Button>
            <Text style={styles.orText}>{l10n.about.orBy}</Text>
            <Button
              mode="outlined"
              style={styles.actionButton}
              contentStyle={styles.feedbackButtonContent}
              icon={ChevronRightButtonIcon}
              onPress={() => setShowFeedback(true)}>
              {l10n.feedback.shareThoughtsButton}
            </Button>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{l10n.about.tour}</Text>
            <Text variant="bodyMedium" style={styles.description}>
              {l10n.about.tourDescription}
            </Text>
            <Button
              mode="outlined"
              onPress={() => uiStore.replayOnboarding()}
              style={styles.actionButton}
              icon={ChevronRightButtonIcon}>
              {l10n.about.showIntroButton}
            </Button>
          </View>

          <View style={styles.section}>
            <Text>{publicLegal.publisher}</Text>
            <Button
              onPress={() => {
                void Linking.openURL(publicLegal.website).catch(() =>
                  Alert.alert('Unable to open website', publicLegal.website),
                );
              }}>
              mr.technology
            </Button>
            <Button
              onPress={() => {
                void Linking.openURL(
                  'mailto:' + publicLegal.contactEmail,
                ).catch(() =>
                  Alert.alert(
                    'Email unavailable',
                    'Use your email app to contact ' + publicLegal.contactEmail,
                  ),
                );
              }}>
              Support / privacy / content reports: {publicLegal.contactEmail}
            </Button>
            <Text>
              Opens your email app. A message is sent only when you send it
              there.
            </Text>
          </View>

          <View style={styles.section}>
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
                    Alert.alert(
                      'Unable to open terms',
                      publicLegal.contactEmail,
                    ),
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
        </View>
      </ScrollView>

      <Sheet
        title={l10n.feedback.title}
        isVisible={showFeedback}
        displayFullHeight
        onClose={() => setShowFeedback(false)}>
        <Sheet.ScrollView contentContainerStyle={styles.feedbackForm}>
          <View style={styles.field}>
            <Text style={styles.label}>{l10n.feedback.useCase.label}</Text>
            <TextInput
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
    </SafeAreaView>
  );
};
