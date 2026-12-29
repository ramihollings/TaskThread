import React, {useContext, useEffect, useState} from 'react';
import {BackHandler, I18nManager, Keyboard} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useIsFocused, useNavigation} from '@react-navigation/native';
import {IconButton} from 'react-native-paper';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  LocalPrivacy,
  OfflineReadinessPanel,
} from '../../components/OfflineReadiness';
import {PersonalCloud} from '../../components/PersonalCloud';
import {KnowledgeBackup} from '../../components/KnowledgeBackup';
import {AccountLink} from '../../navigation/WorkspaceControls';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {standalone} from '../../config/distribution';
import {useTheme} from '../../hooks';
import {L10nContext} from '../../utils';
import {ROUTES} from '../../utils/navigationConstants';
import {AdvancedSettings} from './AdvancedSettings';
import {AppearancePreferences} from './AppearancePreferences';
import {MemorySection} from './MemorySection';
import {SettingsGroup} from './SettingsGroup';
import {createStyles} from './styles';
import {assistant, isSection, pages, type Section} from './destinations';

type Props = {route?: {params?: {section?: string}}};

export function SettingsScreen({route}: Props) {
  const nav = useNavigation<any>();
  const focused = useIsFocused();
  const styles = createStyles(useTheme());
  const l10n = useContext(L10nContext);
  const requested = route?.params?.section;
  const [section, setSection] = useState<Section>(
    isSection(requested) ? requested : 'home',
  );

  // Drawer routes stay mounted. Consume a More search shortcut once.
  useEffect(() => {
    if (!isSection(requested)) return;
    setSection(requested);
    nav.setParams({section: undefined});
  }, [requested, nav]);

  useEffect(() => {
    if (!focused || section === 'home') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      Keyboard.dismiss();
      setSection('home');
      return true;
    });
    return () => listener.remove();
  }, [section, focused]);

  function goBack() {
    Keyboard.dismiss();
    if (section !== 'home') setSection('home');
    else if (nav.canGoBack()) nav.goBack();
    else nav.navigate(ROUTES.EXPLORE);
  }
  const back = (
    <IconButton
      icon={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'}
      accessibilityLabel={section === 'home' ? 'Back' : 'Back to Settings'}
      onPress={goBack}
    />
  );
  if (section === 'advanced') return <AdvancedSettings back={back} />;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ThreadPage
        key={section}
        title={section === 'home' ? 'Settings' : pages[section].title}
        leading={back}>
        {section === 'home' && (
          <ThreadSection>
            <WorkspaceLink
              testID="assistant-settings"
              title={assistant.title}
              description={assistant.description}
              icon={assistant.icon}
              onPress={() => nav.navigate(assistant.route)}
            />
            {Object.values(pages).map(item => (
              <WorkspaceLink
                key={item.section}
                title={item.title}
                description={item.description}
                icon={item.icon}
                testID={'settings-' + item.section}
                onPress={() => setSection(item.section)}
              />
            ))}
          </ThreadSection>
        )}
        {section === 'appearance' && <AppearancePreferences />}
        {section === 'privacy' && (
          <>
            <ThreadSection>
              {standalone ? <PersonalCloud /> : <AccountLink />}
              <KnowledgeBackup />
              <LocalPrivacy />
            </ThreadSection>
            <SettingsGroup
              title="Offline availability"
              keywords="download"
              query="">
              <OfflineReadinessPanel
                onOpenModels={() => nav.navigate(ROUTES.MODELS)}
                onOpenVoice={() => nav.navigate(ROUTES.CAPTURE)}
              />
            </SettingsGroup>
            <SettingsGroup title="Assistant memory" keywords="memory" query="">
              <MemorySection embedded />
            </SettingsGroup>
          </>
        )}
        {section === 'help' && (
          <ThreadSection>
            <WorkspaceLink
              testID="help-knowledge-base-row"
              title="Help & knowledge base"
              icon="book-open-outline"
              description="How to use Task Thread"
              onPress={() => nav.navigate(ROUTES.KNOWLEDGE_BASE)}
            />
            <WorkspaceLink
              testID="app-info-row"
              title={l10n.screenTitles.appInfo}
              icon="information-outline"
              description="Version, licenses and community"
              onPress={() => nav.navigate(ROUTES.APP_INFO)}
            />
            {__DEV__ && (
              <WorkspaceLink
                testID="dev-tools-row"
                title="Dev Tools"
                icon="code-tags"
                description="Developer utilities"
                onPress={() => nav.navigate(ROUTES.DEV_TOOLS)}
              />
            )}
          </ThreadSection>
        )}
      </ThreadPage>
    </SafeAreaView>
  );
}
