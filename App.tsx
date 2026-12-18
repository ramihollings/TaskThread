import * as React from 'react';
import {
  AppState,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import {observer} from 'mobx-react';
import {isHydrated} from 'mobx-persist-store';
import {
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import {Provider as PaperProvider} from 'react-native-paper';
import {BottomSheetModalProvider} from '@gorhom/bottom-sheet';
import {createDrawerNavigator} from '@react-navigation/drawer';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {KeyboardProvider} from 'react-native-keyboard-controller';
import {
  gestureHandlerRootHOC,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';

import {ttsStore, uiStore, billingStore} from './src/store';
import {memoryStore} from './src/store/MemoryStore';
import {useTheme} from './src/hooks';
import {useDeepLinking} from './src/hooks/useDeepLinking';
import {Theme} from './src/utils/types';
import {buildNavigationTheme} from './src/utils/navigationTheme';

import {l10n, initLocale} from './src/locales';
import {L10nContext} from './src/utils';
import {ROUTES} from './src/utils/navigationConstants';
import {AppNavigationShell} from './src/navigation/AppNavigationShell';
import {ActivityScreen} from './src/screens/ThreadHome/ActivityScreen';
import {ThreadHomeScreen} from './src/screens/ThreadHome';
import {ExploreScreen} from './src/screens/ExploreScreen';
import {SettingsButton} from './src/navigation/WorkspaceControls';
import {WorkspaceHomeScreen} from './src/screens/WorkspaceHome';
import {LibraryHomeScreen} from './src/screens/LibraryHome';
import {CaptureScreen} from './src/screens/CaptureScreen';
import {DocumentsScreen} from './src/screens/DocumentsScreen';
import {SkillsScreen} from './src/screens/SkillsScreen';
import {VoiceConversationScreen} from './src/screens/VoiceConversationScreen';
import {ProjectsRoute} from './src/navigation/ProjectsRoute';
import {privacyStore} from './src/store/PrivacyStore';
import {workspaceStore} from './src/store/WorkspaceStore';
import {threadHubStore} from './src/store/ThreadHubStore';
import {avatarPresence} from './src/services/avatarPresence';
import {standalone} from './src/config/distribution';
import {workspaceSyncStore} from './src/store/WorkspaceSyncStore';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from './src/services/privacy/contentPolicy';
import {firebaseNativeBridge} from './src/services/firebase/firebaseNativeBridge';
import {ShareIntakeReview} from './src/components/ShareIntakeReview';

import {
  SidebarContent,
  HeaderLeft,
  AppWithMigration,
  TTSSetupSheet,
  DownloadOverlay,
  HubRunSheetHost,
} from './src/components';
import {
  ModalContainmentProvider,
  ModalContainmentBackground,
} from './src/contexts/ModalContainmentContext';
import {MarkdownProvider} from './src/components/MarkdownView';
import {AutomationBridge, BenchmarkRunnerScreen} from './src/__automation__';
import {
  ChatScreen,
  ModelsScreen,
  SettingsScreen,
  BenchmarkScreen,
  AboutScreen,
  MemoriesScreen,
  KnowledgeBaseScreen,

  // Dev tools screen. Only available in debug mode.
  DevToolsScreen,
} from './src/screens';
import PalsScreen from './src/screens/PalsScreen';
import PatternsScreen from './src/screens/PatternsScreen';
import {
  RoutinesScreen,
  RoutineEditScreen,
  RecordRoutineScreen,
  AutomationDisclosureScreen,
} from './src/screens/Routines';
import {SpacesScreen} from './src/screens/Spaces';
// Lane B (sideload-only): this import is DCE'd from the Play build because
// every use is gated behind __PHONE_AGENT__ (same pattern as __E2E__ above).
import {PhoneAgentScreen} from './src/screens/PhoneAgent';
import {SandboxHost} from './src/services/sandbox';
import {BrowserHost} from './src/services/browser';
import {
  getActiveRouteName,
  getPreviousStartupStage,
  recordStartupStage,
} from './src/services/startupDiagnostic';
import {ErrorBoundary} from './src/components/ErrorBoundary';
import {OnboardingStack} from './src/screens/OnboardingScreens';
import {TutorialHost} from './src/screens/Tutorial';

// Check if app is in debug mode
const isDebugMode = __DEV__;

const Drawer = createDrawerNavigator();

// Component that handles deep linking - must be inside NavigationContainer
const DeepLinkHandler = () => {
  useDeepLinking();
  return null;
};

// Branches between the OnboardingStack (first-launch flow) and the main
// Drawer.Navigator. Both children mount under the same provider tree —
// switching does NOT remount providers above this point.
//
// The hydration check is belt-and-suspenders. AppWithMigrationWrapper
// already gates render on `isHydrated(uiStore)`, but reading the same
// observable here keeps the contract local and survives refactors of the
// outer gate.
type SwitchPointProps = {drawer: React.ReactNode};
const SwitchPoint: React.FC<SwitchPointProps> = observer(({drawer}) => {
  if (!isHydrated(uiStore)) {
    return null;
  }
  if (!uiStore.hasCompletedOnboarding) {
    return <OnboardingStack />;
  }
  // First-run tutorial: a Modal card over the chat, shown once until
  // dismissed (persisted in tutorialStore). It mounts here — inside
  // NavigationContainer, next to the drawer — so it only ever appears
  // after onboarding has completed, and its help step can navigate to
  // the Knowledge Base. No layout or navigation changes.
  return (
    <>
      <TutorialHost />
      {drawer}
    </>
  );
});

const App = observer(() => {
  const navigationRef = useNavigationContainerRef<any>();
  const [navigationReady, setNavigationReady] = React.useState(false);
  const {width: screenWidth} = useWindowDimensions();
  const theme = useTheme();
  const styles = createStyles(theme);
  const currentL10n = l10n[uiStore.language];
  const navigationTheme = buildNavigationTheme(theme);

  // Startup diagnostic: the store inits below are fire-and-forget, so
  // record that startup reached this point. Later stages
  // ("navigation-ready", "screen:<route>", "chat-mounted") are recorded
  // by the NavigationContainer callbacks and ChatScreen.
  React.useEffect(() => {
    void recordStartupStage('stores-init');
  }, []);

  React.useEffect(() => {
    avatarPresence.foreground(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', status =>
      avatarPresence.foreground(status === 'active'),
    );
    return () => {
      subscription.remove();
      avatarPresence.foreground(false);
    };
  }, []);

  // Initialize locale with the current language
  React.useEffect(() => {
    initLocale(uiStore.language);
  }, []);

  // Initialize TTS store (memory gate + AppState/session listeners).
  // Fire-and-forget: `init()` is idempotent and swallows its own errors.
  React.useEffect(() => {
    ttsStore.init().catch(() => {
      // init() swallows its own errors; catch to satisfy no-floating-promises.
    });
  }, []);

  // Start the memory idle scheduler (on-device consolidation only;
  // the cloud path stays off unless the user opts in via Settings).
  // Idempotent: a second start is a no-op.
  React.useEffect(() => {
    memoryStore.startIdleScheduler();
    const stopSync = standalone ? undefined : workspaceSyncStore.start();
    const syncFirebasePrivacyState = () => {
      if (standalone) return;
      const allowed = isContentNetworkAllowed();
      void firebaseNativeBridge.setTelemetryEnabled(allowed);
      if (allowed) {
        void threadHubStore.refreshFirebaseBridge();
      }
    };
    const unsubscribePolicy = subscribeContentPolicy(syncFirebasePrivacyState);
    void Promise.all([
      privacyStore.load(),
      workspaceStore.load(),
      ...(standalone ? [threadHubStore.load()] : []),
    ])
      .then(() => {
        syncFirebasePrivacyState();
      })
      .catch(error => {
        console.warn(
          'Workspace initialization requires attention:',
          error.message,
        );
      });
    return () => {
      unsubscribePolicy();
      stopSync?.();
    };
  }, []);

  // Connect Play Billing and refresh the Pro entitlement from on-device
  // purchase state. Fire-and-forget: `init()` is idempotent and never
  // throws — on builds without Play Billing the status simply becomes
  // 'unavailable' and the paywall degrades gracefully.
  React.useEffect(() => {
    billingStore.init().catch(() => {
      // init() never throws; catch to satisfy no-floating-promises.
    });
  }, []);

  return (
    <GestureHandlerRootView
      style={styles.root}
      onTouchStart={avatarPresence.touch}>
      {__E2E__ ? <AutomationBridge /> : null}
      <SafeAreaProvider>
        <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
          <ModalContainmentProvider>
            <PaperProvider theme={theme}>
              <L10nContext.Provider value={currentL10n}>
                <MarkdownProvider>
                  <NavigationContainer
                    ref={navigationRef}
                    theme={navigationTheme}
                    onReady={() => {
                      setNavigationReady(true);
                      void recordStartupStage('navigation-ready');
                    }}
                    onStateChange={state => {
                      // Breadcrumb the active screen so a crash leaves
                      // behind where the user was (e.g. screen:Onboarding5).
                      const route = getActiveRouteName(state);
                      if (route) {
                        void recordStartupStage(`screen:${route}`);
                        firebaseNativeBridge.logScreenView(route);
                      }
                    }}>
                    <DeepLinkHandler />
                    <SandboxHost />
                    <BrowserHost />
                    <BottomSheetModalProvider>
                      <ModalContainmentBackground style={styles.root}>
                        <SwitchPoint
                          drawer={
                            <Drawer.Navigator
                              initialRouteName={ROUTES.THREAD}
                              backBehavior="history"
                              layout={({children, state, navigation}) => (
                                <AppNavigationShell
                                  routeName={state.routes[state.index].name}
                                  onNavigate={route =>
                                    navigation.navigate(route)
                                  }>
                                  {children}
                                </AppNavigationShell>
                              )}
                              screenOptions={({route}) => ({
                                headerRight:
                                  route.name === ROUTES.SETTINGS
                                    ? undefined
                                    : () => <SettingsButton />,
                                headerTitle: '',
                                headerLeft: () => <HeaderLeft />,
                                drawerStyle: {
                                  width:
                                    screenWidth > 400 ? 320 : screenWidth * 0.8,
                                  backgroundColor: theme.colors.background,
                                },
                                headerStyle: {
                                  backgroundColor: theme.colors.background,
                                },
                                headerTintColor: theme.colors.onBackground,
                                headerTitleStyle: styles.headerTitle,
                              })}
                              drawerContent={props => (
                                <SidebarContent {...props} />
                              )}>
                              <Drawer.Screen
                                name={ROUTES.THREAD}
                                component={ThreadHomeScreen}
                                options={{headerShown: false}}
                              />
                              <Drawer.Screen
                                name={ROUTES.ACTIVITY}
                                component={ActivityScreen}
                                options={{headerShown: false}}
                              />
                              <Drawer.Screen
                                name={ROUTES.CAPTURE}
                                component={CaptureScreen}
                              />
                              <Drawer.Screen
                                name={ROUTES.WORKSPACE}
                                component={WorkspaceHomeScreen}
                                options={{headerShown: false}}
                              />
                              <Drawer.Screen
                                name={ROUTES.EXPLORE}
                                component={ExploreScreen}
                                options={{headerShown: false}}
                              />
                              <Drawer.Screen
                                name={ROUTES.LIBRARY}
                                component={LibraryHomeScreen}
                              />
                              <Drawer.Screen
                                name={ROUTES.CHAT}
                                component={gestureHandlerRootHOC(ChatScreen)}
                                options={{
                                  headerShown: false,
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.DOCUMENTS}
                                component={gestureHandlerRootHOC(
                                  DocumentsScreen,
                                )}
                                options={{
                                  title: 'Documents',
                                  drawerItemStyle: {display: 'none'},
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.PROJECTS}
                                component={gestureHandlerRootHOC(ProjectsRoute)}
                                options={{
                                  title: 'Projects & tasks',
                                  drawerItemStyle: {display: 'none'},
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.SKILLS}
                                component={gestureHandlerRootHOC(SkillsScreen)}
                                options={{
                                  title: 'Skills',
                                  drawerItemStyle: {display: 'none'},
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.VOICE_CONVERSATION}
                                component={gestureHandlerRootHOC(
                                  VoiceConversationScreen,
                                )}
                                options={{
                                  title: 'Talk to your Thread',
                                  drawerItemStyle: {display: 'none'},
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.PALS}
                                component={gestureHandlerRootHOC(PalsScreen)}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: currentL10n.screenTitles.pals,
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.PATTERNS}
                                component={gestureHandlerRootHOC(
                                  PatternsScreen,
                                )}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: currentL10n.screenTitles.patterns,
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.MODELS}
                                component={gestureHandlerRootHOC(ModelsScreen)}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: currentL10n.screenTitles.models,
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.BENCHMARK}
                                component={gestureHandlerRootHOC(
                                  BenchmarkScreen,
                                )}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: currentL10n.screenTitles.benchmark,
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.SETTINGS}
                                component={gestureHandlerRootHOC(
                                  SettingsScreen,
                                )}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: currentL10n.screenTitles.settings,
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.APP_INFO}
                                component={gestureHandlerRootHOC(AboutScreen)}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: currentL10n.screenTitles.appInfo,
                                }}
                              />

                              <Drawer.Screen
                                name={ROUTES.MEMORIES}
                                component={gestureHandlerRootHOC(
                                  MemoriesScreen,
                                )}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: currentL10n.screenTitles.memories,
                                }}
                              />
                              {/* Task Thread Routines (Lane A, prod-safe deterministic automation) */}
                              <Drawer.Screen
                                name={ROUTES.ROUTINES}
                                component={gestureHandlerRootHOC(
                                  RoutinesScreen,
                                )}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: 'Routines',
                                }}
                              />
                              {/* Task Thread Spaces (pinned generated screens) */}
                              <Drawer.Screen
                                name={ROUTES.SPACES}
                                component={gestureHandlerRootHOC(SpacesScreen)}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: 'Spaces',
                                }}
                              />
                              {/* Knowledge base (Help screen). Hidden from
                              the drawer; reached from Settings and from the
                              tutorial via {articleId} route param. */}
                              <Drawer.Screen
                                name={ROUTES.KNOWLEDGE_BASE}
                                component={gestureHandlerRootHOC(
                                  KnowledgeBaseScreen,
                                )}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: 'Help & knowledge base',
                                  drawerItemStyle: {display: 'none'},
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.ROUTINE_EDIT}
                                component={gestureHandlerRootHOC(
                                  RoutineEditScreen,
                                )}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: 'Edit Routine',
                                  drawerItemStyle: {display: 'none'},
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.RECORD_ROUTINE}
                                component={gestureHandlerRootHOC(
                                  RecordRoutineScreen,
                                )}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: 'Record Routine',
                                  drawerItemStyle: {display: 'none'},
                                }}
                              />
                              <Drawer.Screen
                                name={ROUTES.AUTOMATION_DISCLOSURE}
                                component={gestureHandlerRootHOC(
                                  AutomationDisclosureScreen,
                                )}
                                options={{
                                  headerStyle: styles.headerWithoutDivider,
                                  title: 'Automation Access',
                                  drawerItemStyle: {display: 'none'},
                                }}
                              />

                              {/*
                      Lane B autonomous phone agent — SIDELOAD ONLY.
                      Gated behind __PHONE_AGENT__ (babel transform-define, true
                      only for the sideload flavor) so it is DCE'd from the Play
                      build. Play policy prohibits autonomous accessibility
                      agents in Play-distributed apps.
                    */}
                              {__PHONE_AGENT__ && (
                                <Drawer.Screen
                                  name={ROUTES.PHONE_AGENT}
                                  component={gestureHandlerRootHOC(
                                    PhoneAgentScreen,
                                  )}
                                  options={{
                                    headerStyle: styles.headerWithoutDivider,
                                    title: 'Phone Agent',
                                  }}
                                />
                              )}

                              {/* Only show Dev Tools screen in debug mode */}
                              {isDebugMode && (
                                <Drawer.Screen
                                  name={ROUTES.DEV_TOOLS}
                                  component={gestureHandlerRootHOC(
                                    DevToolsScreen,
                                  )}
                                  options={{
                                    headerStyle: styles.headerWithoutDivider,
                                    title: 'Dev Tools',
                                  }}
                                />
                              )}

                              {/*
                      E2E-only deep-link-driven benchmark matrix runner.
                      Hidden from the drawer sidebar via
                      drawerItemStyle:{display:'none'}; reachable only by
                      the deep link taskthread://e2e/benchmark in the e2e
                      flavor build (see useDeepLinking cold-launch effect
                      and android/app/src/e2e/AndroidManifest.xml).
                    */}
                              {__E2E__ && (
                                <Drawer.Screen
                                  name={ROUTES.BENCHMARK_RUNNER}
                                  component={gestureHandlerRootHOC(
                                    BenchmarkRunnerScreen,
                                  )}
                                  options={{
                                    headerStyle: styles.headerWithoutDivider,
                                    title: 'Benchmark Runner',
                                    drawerItemStyle: {display: 'none'},
                                  }}
                                />
                              )}
                            </Drawer.Navigator>
                          }
                        />
                      </ModalContainmentBackground>
                      <TTSSetupSheet />
                      {!uiStore.hasCompletedOnboarding ? (
                        <DownloadOverlay floating />
                      ) : null}
                      <HubRunSheetHost />
                      {navigationReady && uiStore.hasCompletedOnboarding ? (
                        <ShareIntakeReview
                          navigate={(route, params) => {
                            if (!navigationRef.isReady()) {
                              throw new Error(
                                'Navigation is not ready. Try again.',
                              );
                            }
                            navigationRef.navigate(route, params);
                          }}
                        />
                      ) : null}
                    </BottomSheetModalProvider>
                  </NavigationContainer>
                </MarkdownProvider>
              </L10nContext.Provider>
            </PaperProvider>
          </ModalContainmentProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
});

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    headerWithoutDivider: {
      elevation: 0,
      shadowOpacity: 0,
      borderBottomWidth: 0,
      backgroundColor: theme.colors.background,
    },
    headerWithDivider: {
      backgroundColor: theme.colors.background,
    },
    headerTitle: {
      ...theme.fonts.titleSmall,
    },
  });

// Neutral background-only hold, rendered until mobx-persist-store has
// loaded UIStore from AsyncStorage. It is a single full-screen View whose
// only meaningful property is backgroundColor, resolved from the system
// color scheme. Deliberately carries NO branding, NO Text, NO
// SafeAreaProvider, NO insets, and NO spinner: a flat colored View has
// nothing to match against either native launch surface (iOS has a branded
// storyboard, Android has no native launch screen), so it cannot diverge
// from native on any axis and reads simply as "app launching".
const splashStyles = StyleSheet.create({
  light: {flex: 1, backgroundColor: '#ffffff'},
  dark: {flex: 1, backgroundColor: '#000000'},
  stageText: {
    position: 'absolute',
    bottom: 24,
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 12,
    color: '#8A919C',
  },
});

// The one deliberate exception to the "no Text" rule below: a single dim
// line naming the previous launch's last startup stage (e.g. "Last launch
// reached: Onboarding5"). It only renders when a previous launch actually
// recorded a stage, and only so the user can read it back if the app
// crashes again during startup.
const HydrationHold = () => {
  const [previousStage, setPreviousStage] = React.useState<string | null>(null);
  React.useEffect(() => {
    let mounted = true;
    void getPreviousStartupStage().then(record => {
      if (mounted && record) {
        setPreviousStage(record.stage);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);
  return (
    <View
      testID="hydration-splash"
      style={
        uiStore.colorScheme === 'light' ? splashStyles.light : splashStyles.dark
      }>
      {previousStage ? (
        <Text testID="hydration-startup-stage" style={splashStyles.stageText}>
          Last launch reached: {previousStage}
        </Text>
      ) : null}
    </View>
  );
};

// Wrap the App component with AppWithMigration to show migration UI when
// needed. Gates the first render of any theme-consuming subtree on
// mobx-persist-store hydration so persisted `language` and `colorScheme`
// are observed on first paint.
//
// The gate must wrap App itself (App calls useTheme() BEFORE <PaperProvider>
// mounts), so AppWithMigrationWrapper — which sits above App and has no
// theme dependency — is the chosen host. While unhydrated it renders the
// neutral background-only hold above.
const AppWithMigrationWrapper = observer(() => {
  return (
    // Root error boundary: a render throw anywhere below (avatar, chat,
    // onboarding, hydration hold) becomes a fallback screen with a retry button instead
    // of a fatal crash in release builds.
    <ErrorBoundary>
      {!isHydrated(uiStore) ? (
        <HydrationHold />
      ) : (
        <AppWithMigration>
          <App />
        </AppWithMigration>
      )}
    </ErrorBoundary>
  );
});

export default AppWithMigrationWrapper;
