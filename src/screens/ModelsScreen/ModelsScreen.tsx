import {getOnboardingModelOptions} from '../../services/deviceRules/recommendations';
import {privacyStore} from '../../store/PrivacyStore';
import {isDraftOnlyModel} from '../../utils';
import {ConnectedAccountsSection} from '../SettingsScreen/ConnectedAccountsSection';
import {openAIFirst} from '../../utils/serverTypes';
import React, {useState, useContext, useEffect, useRef} from 'react';
import {useNavigation, useIsFocused} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {ROUTES} from '../../utils/navigationConstants';
import {useSuprTheme} from '../../components/SuprSurface';
import {threadGlass} from '../../theme/threadGlass';
import {
  FlatList,
  RefreshControl,
  Platform,
  Alert,
  View,
  Keyboard,
  BackHandler,
  I18nManager,
} from 'react-native';

import {reaction, computed} from 'mobx';
import {v4 as uuidv4} from 'uuid';
import 'react-native-get-random-values';
import {observer} from 'mobx-react-lite';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {pick, types} from '@react-native-documents/picker';
import {Portal, Text, Button, IconButton} from 'react-native-paper';

import {useTheme} from '../../hooks';

import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  ThreadAvatar,
  useThreadAvatarConfig,
} from '../../components/ThreadAvatar';
import {ModelsHeaderRight} from '../../components/ModelsHeaderRight';
import {ModelCard} from './ModelCard';
import {createStyles} from './styles';
import {CatalogPanel} from './CatalogPanel/CatalogPanel';
import {HFModelSearch} from './HFModelSearch';
import {ModelAccordion} from './ModelAccordion';
import {
  DownloadErrorDialog,
  AccessibleSnackbar,
  ErrorSnackbar,
  ModelSettingsSheet,
  ModelErrorReportSheet,
  RemoteModelSheet,
  ServerDetailsSheet,
} from '../../components';

import {uiStore, modelStore, hfStore, UIStore, serverStore} from '../../store';

import {L10nContext} from '../../utils';
import {Model, ModelOrigin} from '../../utils/types';
import {ErrorState} from '../../utils/errors';

const titles = {
  home: 'Assistant settings',
  providers: 'Online replies',
  device: 'On this device',
  picks: 'Device picks',
  manage: 'Manage models',
};
type Section = keyof typeof titles;

export const ModelsScreen: React.FC = observer(() => {
  const l10n = useContext(L10nContext);
  const nav = useNavigation<any>();
  const focused = useIsFocused();
  const list = useRef<FlatList<{type: string; items: Model[]}>>(null);
  const [section, setSection] = useState<Section>('home');
  const online = privacyStore.hydrated && !privacyStore.localOnly;
  const showProviders = section === 'providers' && online;
  const glass = threadGlass[useSuprTheme().mode];
  const showSources = section === 'manage';
  const [providersVisited, setProvidersVisited] = useState(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [hfSearchVisible, setHFSearchVisible] = useState(false);
  const [isCopyingModel, setIsCopyingModel] = useState(false);
  const [selectedModel, setSelectedModel] = useState<Model | undefined>();
  const [settingsVisible, setSettingsVisible] = useState(false);

  // Centralized error state tracking - derive directly from MobX stores
  const [activeError, setActiveError] = useState<ErrorState | null>(null);
  const [isShowingErrorDialog, setIsShowingErrorDialog] = useState(false);

  // Model error report sheet state
  const [isErrorReportVisible, setIsErrorReportVisible] = useState(false);
  const [errorToReport, setErrorToReport] = useState<ErrorState | null>(null);

  // Remote model / server details sheets
  const [remoteModelSheetVisible, setRemoteModelSheetVisible] = useState(false);
  const [serverDetailsSheetVisible, setServerDetailsSheetVisible] =
    useState(false);
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);

  const theme = useTheme();
  const styles = createStyles(theme);
  const {config} = useThreadAvatarConfig();

  // Keep a half-entered key while comparing options here. Discard it on leaving
  // this screen or switching to local-only mode, even in a persistent drawer.
  useEffect(() => {
    if (!focused || !online) {
      setProvidersVisited(false);
      if (!focused || section === 'providers') setSection('home');
    }
  }, [focused, online, section]);

  useEffect(() => {
    list.current?.scrollToOffset({offset: 0, animated: false});
  }, [section]);

  const parent = section === 'picks' ? 'device' : 'home';
  const sheetOpen =
    hfSearchVisible ||
    settingsVisible ||
    remoteModelSheetVisible ||
    serverDetailsSheetVisible ||
    isErrorReportVisible ||
    isShowingErrorDialog;
  useEffect(() => {
    if (!focused || section === 'home' || sheetOpen) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      Keyboard.dismiss();
      setSection(parent);
      return true;
    });
    return () => listener.remove();
  }, [focused, section, parent, sheetOpen]);

  const goBack = () => {
    Keyboard.dismiss();
    if (section !== 'home') setSection(parent);
    else if (nav.canGoBack()) nav.goBack();
    else nav.navigate(ROUTES.SETTINGS, {section: 'home'});
  };

  const filters = uiStore.pageStates.modelsScreen.filters;
  const expandedGroups = uiStore.pageStates.modelsScreen.expandedGroups;

  // Set up MobX reactions to track store changes
  useEffect(() => {
    // Create a reaction for error handling
    const errorDisposer = reaction(
      // Track these observable values
      () => ({
        hfError: hfStore.error,
        downloadError: modelStore.downloadError,
        modelLoadError: modelStore.modelLoadError,
      }),
      // React to changes
      data => {
        // First check if there's a download error that should show a dialog
        const hasDialogError =
          data.downloadError && data.downloadError.metadata?.modelId;

        setIsShowingErrorDialog(!!hasDialogError);

        // Then determine which error to show in the snackbar
        if (hasDialogError) {
          // If showing a dialog, don't show snackbar
          setActiveError(null);
        } else if (data.modelLoadError) {
          // Model load errors should show in snackbar
          setActiveError(data.modelLoadError);
        } else if (data.hfError) {
          // If we have an HF error, show it
          setActiveError(data.hfError);
        } else if (data.downloadError) {
          // For download errors without model ID, show in snackbar
          setActiveError(data.downloadError);
        } else {
          // No errors to show
          setActiveError(null);
        }
      },
    );

    // Clean up the reaction when component unmounts
    return () => {
      errorDisposer();
    };
  }, []); // Only run setup once

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await modelStore.refreshDownloadStatuses();
      if (modelStore.catalogStatus?.feedUrl)
        await modelStore.refreshModelCatalog(true);
    } finally {
      setRefreshing(false);
    }
  };

  const handleOpenSettings = (model: Model) => {
    setSelectedModel(model);
    setSettingsVisible(true);
  };

  const handleCloseSettings = () => {
    setSettingsVisible(false);
    setSelectedModel(undefined);
  };

  const handleAddRemoteModel = () => {
    setRemoteModelSheetVisible(true);
  };

  const handleManageServers = () => {
    const servers = openAIFirst(serverStore.servers);
    if (servers.length === 1) {
      handleOpenServerDetails(servers[0].id);
    } else if (servers.length > 1) {
      Alert.alert(l10n.settings.manageServers, undefined, [
        ...servers.map(server => ({
          text: server.name,
          onPress: () => handleOpenServerDetails(server.id),
        })),
        {text: l10n.common.cancel, style: 'cancel' as const},
      ]);
    }
  };

  const handleOpenServerDetails = (serverId: string) => {
    setSelectedServerId(serverId);
    setServerDetailsSheetVisible(true);
  };

  const handleDismissError = () => {
    // Clear errors from all stores
    hfStore.clearError();
    modelStore.clearDownloadError();
    modelStore.clearModelLoadError();
  };

  const handleRetryAction = () => {
    if (activeError?.context === 'search') {
      hfStore.fetchModels();
    } else if (activeError?.context === 'download') {
      modelStore.retryDownload();
    } else if (activeError?.context === 'modelInit') {
      // Retry model initialization
      const modelId = activeError.metadata?.modelId;
      if (modelId) {
        const model = modelStore.models.find(m => m.id === modelId);
        if (model) {
          modelStore.selectModel(model);
        }
      }
    }
    handleDismissError();
  };

  const handleReportModelError = () => {
    if (activeError?.context === 'modelInit') {
      setErrorToReport(activeError);
      setIsErrorReportVisible(true);
      handleDismissError();
    }
  };

  const handleCloseErrorReport = () => {
    setIsErrorReportVisible(false);
    setErrorToReport(null);
  };

  const handleAddLocalModel = async () => {
    if (isCopyingModel) {
      return;
    }

    pick({
      type: Platform.OS === 'ios' ? 'public.data' : types.allFiles,
    })
      .then(async res => {
        let [file] = res;
        if (file) {
          // Assign a default name if file.name is null or undefined
          // Not sure if this can ever happen, though.
          let fileName =
            file.name || file.uri.split('/').pop() || `file_${uuidv4()}`;

          const permanentDir = `${RNFS.DocumentDirectoryPath}/models/local`;
          let permanentPath = `${permanentDir}/${fileName}`;
          if (!(await RNFS.exists(permanentDir))) {
            await RNFS.mkdir(permanentDir);
          }

          if (await RNFS.exists(permanentPath)) {
            const choice = await new Promise<'replace' | 'keep' | 'cancel'>(
              resolve => {
                Alert.alert(
                  l10n.models.fileManagement.fileAlreadyExists,
                  l10n.models.fileManagement.fileAlreadyExistsMessage,
                  [
                    {
                      text: l10n.models.fileManagement.replace,
                      onPress: () => resolve('replace'),
                    },
                    {
                      text: l10n.models.fileManagement.keepBoth,
                      onPress: () => resolve('keep'),
                    },
                    {
                      text: l10n.common.cancel,
                      onPress: () => resolve('cancel'),
                      style: 'cancel',
                    },
                  ],
                );
              },
            );

            switch (choice) {
              case 'replace':
                await RNFS.unlink(permanentPath);
                modelStore.removeModelByFullPath(permanentPath);
                break;
              case 'keep':
                let counter = 1;
                const nameParts = fileName.split('.');
                const ext = nameParts.length > 1 ? nameParts.pop() : '';
                const name = nameParts.join('.');
                do {
                  permanentPath = `${permanentDir}/${name}_${counter}.${ext}`;
                  counter++;
                } while (await RNFS.exists(permanentPath));
                break;
              case 'cancel':
                console.log('File copy cancelled by user');
                return;
            }
          }

          try {
            setIsCopyingModel(true);
            await RNFS.copyFile(file.uri, permanentPath);
            await modelStore.addLocalModel(permanentPath);
          } catch (e) {
            Alert.alert(
              l10n.models.fileManagement.copyFailed,
              e instanceof Error ? e.message : String(e),
            );
          } finally {
            setIsCopyingModel(false);
          }
        }
      })
      .catch(e => console.log('No file picked, error: ', e.message));
  };

  const activeModelId = modelStore.activeModel?.id;
  const models = showSources ? modelStore.displayModels : [];
  const localChoice =
    modelStore.availableModels.find(
      m =>
        m.origin !== ModelOrigin.REMOTE &&
        !isDraftOnlyModel(m) &&
        m.id === modelStore.lastUsedModelId,
    ) ??
    modelStore.availableModels.find(
      m => m.origin !== ModelOrigin.REMOTE && !isDraftOnlyModel(m),
    );

  const recommended = getOnboardingModelOptions(
    modelStore.recommendedModels ?? modelStore.models,
    'smartchat',
  )[0]?.model;
  const active = modelStore.engine ? modelStore.activeModel : undefined;
  const remote = active?.origin === ModelOrigin.REMOTE;
  const activeLocal = active && !remote;
  const status = modelStore.isContextLoading
    ? 'Getting ready'
    : activeLocal
      ? 'On-device replies'
      : remote && online
        ? 'Online replies'
        : 'Private search is ready';
  const detail = modelStore.isContextLoading
    ? 'You can keep working while your assistant starts.'
    : activeLocal
      ? 'Your assistant replies on this device.'
      : remote && online
        ? 'Chat uses ' + (active?.serverName || 'your provider') + '.'
        : 'You can save and search without setting up chat.';
  // useMemo uses shallow comaprison for dependencies,
  // so we use computed instead for deep comparison
  // (model state changes not-downloaded -> downloaded)
  const filteredAndSortedModels = computed(() => {
    let result = models;
    if (filters.includes('downloaded')) {
      result = result.filter(model => model.isDownloaded);
    }
    if (!filters.includes('grouped')) {
      result = [...result].sort((a, b) => {
        if (a.isDownloaded && !b.isDownloaded) {
          return -1;
        }
        if (!a.isDownloaded && b.isDownloaded) {
          return 1;
        }
        return 0;
      });
    }
    if (filters.includes('hf')) {
      result = result.filter(model => model.origin === ModelOrigin.HF);
    }
    return result;
  }).get();

  const getGroupDisplayName = (key: string) => {
    switch (key) {
      case UIStore.GROUP_KEYS.READY_TO_USE:
        return l10n.models.labels.availableToUse;
      case UIStore.GROUP_KEYS.AVAILABLE_TO_DOWNLOAD:
        return l10n.models.labels.availableToDownload;
      default:
        return key;
    }
  };

  const groupedModels = computed(() => {
    if (!filters.includes('grouped')) {
      return {
        [UIStore.GROUP_KEYS.READY_TO_USE]: filteredAndSortedModels.filter(
          model => model.isDownloaded || model.origin === ModelOrigin.REMOTE,
        ),
        [UIStore.GROUP_KEYS.AVAILABLE_TO_DOWNLOAD]:
          filteredAndSortedModels.filter(
            model => !model.isDownloaded && model.origin !== ModelOrigin.REMOTE,
          ),
      };
    }

    return filteredAndSortedModels.reduce(
      (acc, item) => {
        const groupKey =
          item.origin === ModelOrigin.LOCAL || item.isLocal
            ? l10n.models.labels.localModel
            : item.type || l10n.models.labels.unknownGroup;

        if (!acc[groupKey]) {
          acc[groupKey] = [];
        }
        acc[groupKey].push(item);
        return acc;
      },
      {} as Record<string, Model[]>,
    );
  }).get();

  const toggleGroup = (type: string) => {
    const currentExpandedGroups =
      uiStore.pageStates.modelsScreen.expandedGroups;
    const updatedExpandedGroups = {
      ...currentExpandedGroups,
      [type]: !currentExpandedGroups[type],
    };
    uiStore.setValue('modelsScreen', 'expandedGroups', updatedExpandedGroups);
  };

  const renderGroupHeader = ({item: group}) => {
    const isExpanded = expandedGroups[group.type];
    const displayName = filters.includes('grouped')
      ? group.type
      : getGroupDisplayName(group.type);
    const description =
      !filters.includes('grouped') &&
      group.type === UIStore.GROUP_KEYS.AVAILABLE_TO_DOWNLOAD
        ? l10n.models.labels.useAddButtonForMore
        : undefined;
    return (
      <ModelAccordion
        group={{...group, type: displayName}}
        expanded={isExpanded}
        description={description}
        onPress={() => toggleGroup(group.type)}>
        <FlatList
          scrollEnabled={false}
          data={group.items}
          keyExtractor={subItem => subItem.id}
          renderItem={({item: subItem}) => (
            <ModelCard
              model={subItem}
              activeModelId={activeModelId}
              onOpenSettings={() => handleOpenSettings(subItem)}
              onOpenServerDetails={handleOpenServerDetails}
            />
          )}
        />
      </ModelAccordion>
    );
  };

  const flatListModels = Object.keys(groupedModels)
    .map(type => ({
      type,
      items: groupedModels[type],
    }))
    .filter(group => group.items.length > 0);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ThreadPage
        title={titles[section]}
        leading={
          <IconButton
            icon={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'}
            accessibilityLabel={
              section === 'home' ? 'Back' : 'Back to ' + titles[parent]
            }
            onPress={goBack}
          />
        }
        action={showSources ? <ModelsHeaderRight /> : undefined}
        scroll={false}
        testID="models-screen">
        {/* Show Error Snackbar only if no dialog is visible */}
        {!isShowingErrorDialog && activeError && (
          <ErrorSnackbar
            error={activeError}
            onDismiss={handleDismissError}
            onRetry={handleRetryAction}
            onReport={handleReportModelError}
          />
        )}

        <FlatList
          ref={list}
          ListHeaderComponent={
            <View style={styles.inventoryHeader}>
              {section === 'home' && (
                <ThreadSection>
                  <View style={styles.readinessRow}>
                    <ThreadAvatar size={64} config={config} paused />
                    <View
                      style={styles.readinessCopy}
                      accessibilityLiveRegion="polite">
                      <Text accessibilityRole="header" variant="titleMedium">
                        {status}
                      </Text>
                      <Text style={styles.supporting}>{detail}</Text>
                    </View>
                  </View>
                  {!online && (
                    <Text style={styles.supporting} testID="providers-paused">
                      {privacyStore.error
                        ? 'Online replies are paused. Check Data & privacy in Settings.'
                        : privacyStore.hydrated
                          ? 'Stay on this device is on. Online replies are paused.'
                          : 'Online replies are paused while privacy settings load.'}
                    </Text>
                  )}
                  <View
                    style={[
                      styles.group,
                      {
                        backgroundColor: glass.fill,
                        borderColor: glass.edge,
                        borderTopColor: glass.shine,
                      },
                    ]}>
                    {online && (
                      <WorkspaceLink
                        icon="cloud-outline"
                        title="OpenAI & other providers"
                        description="Use your own account and API key"
                        testID="openai-setup"
                        onPress={() => {
                          setProvidersVisited(true);
                          setSection('providers');
                        }}
                      />
                    )}
                    <WorkspaceLink
                      icon="cellphone-lock"
                      title="On this device"
                      description={
                        activeLocal
                          ? active.name
                          : localChoice
                            ? 'Use a model already on this device'
                            : 'Download a model for offline chat'
                      }
                      testID="on-device-setup"
                      onPress={() => setSection('device')}
                    />
                    <WorkspaceLink
                      icon="tune-variant"
                      title="Manage models"
                      description="Files, servers and advanced options"
                      testID="show-model-options"
                      onPress={() => setSection('manage')}
                    />
                  </View>
                </ThreadSection>
              )}
              {online && providersVisited && (
                <View
                  style={!showProviders && styles.hidden}
                  accessibilityElementsHidden={!showProviders}
                  importantForAccessibility={
                    showProviders ? 'auto' : 'no-hide-descendants'
                  }>
                  <ConnectedAccountsSection />
                </View>
              )}
              {section === 'device' && (
                <ThreadSection>
                  {activeLocal ? (
                    <>
                      <Text variant="titleMedium">{active.name}</Text>
                      <Text style={styles.supporting}>
                        In use for on-device replies
                      </Text>
                    </>
                  ) : localChoice ? (
                    <>
                      <Text variant="titleMedium">{localChoice.name}</Text>
                      <Text style={styles.supporting}>
                        Already downloaded. Chat works offline.
                      </Text>
                      <Button
                        mode="contained"
                        disabled={modelStore.isContextLoading}
                        onPress={() =>
                          modelStore
                            .chooseForChat(localChoice)
                            .catch(e =>
                              Alert.alert('Could not load model', e.message),
                            )
                        }>
                        Use on-device replies
                      </Button>
                    </>
                  ) : recommended ? (
                    <>
                      <Text variant="titleMedium">{recommended.name}</Text>
                      <Text style={styles.supporting}>
                        Suggested for your device. After the download, you can
                        chat offline.
                      </Text>
                      <Button
                        mode="contained"
                        disabled={modelStore.isDownloading(recommended.id)}
                        onPress={() =>
                          modelStore
                            .checkSpaceAndDownload(recommended.id)
                            .catch(() =>
                              Alert.alert(
                                'Download unavailable',
                                'Check storage and your connection.',
                              ),
                            )
                        }>
                        {modelStore.isDownloading(recommended.id)
                          ? 'Downloading…'
                          : 'Download · ' +
                            (recommended.size / 1024 ** 3).toFixed(1) +
                            ' GB'}
                      </Button>
                    </>
                  ) : (
                    <Text style={styles.supporting}>
                      No device recommendation yet. Browse available models or
                      use Manage models to import a file.
                    </Text>
                  )}
                  <WorkspaceLink
                    icon="cellphone-check"
                    title="Device picks"
                    description="Compare suggestions and manage catalog updates"
                    testID="device-picks"
                    onPress={() => setSection('picks')}
                  />
                  <WorkspaceLink
                    icon="magnify"
                    title="Browse Hugging Face"
                    description="Search the online model library"
                    testID="hf-fab"
                    onPress={() => setHFSearchVisible(true)}
                  />
                </ThreadSection>
              )}
              {section === 'picks' && <CatalogPanel />}
              {showSources && (
                <ThreadSection title="Files and servers">
                  <View
                    style={styles.sourceActions}
                    testID="model-source-actions">
                    <Button
                      mode="outlined"
                      icon="file-plus-outline"
                      testID="local-fab"
                      onPress={handleAddLocalModel}
                      disabled={isCopyingModel}>
                      Import local file
                    </Button>
                    {online && (
                      <Button
                        mode="outlined"
                        icon="cloud-outline"
                        testID="remote-fab"
                        onPress={handleAddRemoteModel}>
                        Add custom server
                      </Button>
                    )}
                    {serverStore.servers.length > 0 && (
                      <Button
                        mode="text"
                        testID="manage-servers-button"
                        onPress={handleManageServers}>
                        Manage servers
                      </Button>
                    )}
                  </View>
                </ThreadSection>
              )}
              {showSources && (
                <Text
                  accessibilityRole="header"
                  variant="titleMedium"
                  style={styles.inventoryTitle}>
                  Your models
                </Text>
              )}
            </View>
          }
          ListEmptyComponent={
            showSources ? (
              <ThreadSection>
                <Text style={styles.supporting}>
                  No models to show. Check the filters or go back to On this
                  device for downloads.
                </Text>
              </ThreadSection>
            ) : null
          }
          testID="flat-list"
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContainer}
          data={showSources ? flatListModels : []}
          keyExtractor={item => item.type}
          extraData={activeModelId}
          renderItem={renderGroupHeader}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[theme.colors.primary]}
            />
          }
        />

        {/* DownloadErrorDialog with Portal for better visibility */}
        <Portal>
          <DownloadErrorDialog
            visible={isShowingErrorDialog}
            onDismiss={() => {
              modelStore.clearDownloadError();
            }}
            error={modelStore.downloadError}
            model={
              modelStore.downloadError?.metadata?.modelId
                ? modelStore.models.find(
                    m => m.id === modelStore.downloadError?.metadata?.modelId,
                  )
                : undefined
            }
            onTryAgain={modelStore.retryDownload}
          />
        </Portal>

        <HFModelSearch
          visible={hfSearchVisible}
          onDismiss={() => setHFSearchVisible(false)}
        />
        <AccessibleSnackbar
          testID="copy-model-snackbar"
          visible={isCopyingModel}
          onDismiss={() => {}}
          duration={86400000}
          severity="info">
          {l10n.models.fileManagement.copyingModel}
        </AccessibleSnackbar>
        <ModelSettingsSheet
          isVisible={settingsVisible}
          onClose={handleCloseSettings}
          model={selectedModel}
        />
        <ModelErrorReportSheet
          isVisible={isErrorReportVisible}
          onClose={handleCloseErrorReport}
          error={errorToReport}
        />
        <RemoteModelSheet
          isVisible={remoteModelSheetVisible}
          onDismiss={() => setRemoteModelSheetVisible(false)}
        />
        <ServerDetailsSheet
          isVisible={serverDetailsSheetVisible}
          onDismiss={() => {
            setServerDetailsSheetVisible(false);
            setSelectedServerId(null);
          }}
          serverId={selectedServerId}
        />
      </ThreadPage>
    </SafeAreaView>
  );
});
