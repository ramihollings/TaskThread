// Navigation route names
export const ROUTES = {
  // Personal workspace destinations; existing feature routes remain stable.
  THREAD: 'Thread',
  ACTIVITY: 'Activity',
  CAPTURE: 'Capture',
  WORKSPACE: 'Workspace',
  EXPLORE: 'Explore',
  LIBRARY: 'Library',
  DOCUMENTS: 'Documents',
  PROJECTS: 'Projects',
  SKILLS: 'Skills',
  VOICE_CONVERSATION: 'VoiceConversation',

  // Main app routes
  CHAT: 'Chat',
  MODELS: 'Models',
  PALS: 'Pals (experimental)',
  PATTERNS: 'Patterns',
  BENCHMARK: 'Benchmark',
  SETTINGS: 'Settings',
  APP_INFO: 'App Info',
  MEMORIES: 'Memories',

  // In-app searchable help / knowledge base. Hidden from the drawer;
  // reached from Settings ("Help & knowledge base") and from the
  // tutorial via navigate(ROUTES.KNOWLEDGE_BASE, {articleId}).
  KNOWLEDGE_BASE: 'Knowledge Base',

  // Pinned generated screens (trackers, planners, boards). Pro-gated.
  SPACES: 'Spaces',

  // Task Thread Routines (Lane A, prod-safe deterministic automation).
  ROUTINES: 'Routines',
  ROUTINE_EDIT: 'RoutineEdit',
  RECORD_ROUTINE: 'RecordRoutine',
  AUTOMATION_DISCLOSURE: 'AutomationDisclosure',

  // Lane B autonomous phone agent. Sideload-only: rendered behind
  // __PHONE_AGENT__ in App.tsx so it is DCE'd from the Play build.
  PHONE_AGENT: 'PhoneAgent',

  // Dev tools route. Only available in debug mode.
  DEV_TOOLS: 'Dev Tools',

  // E2E-only deep-link-driven matrix runner. Hidden from drawer sidebar via
  // drawerItemStyle:{display:'none'}; reachable only by the deep link
  // taskthread://e2e/benchmark in the e2e flavor build. The URL prefix,
  // matcher, and autostart parser live in src/__automation__/benchmarkRoute
  // so the automation protocol stays inside the __automation__ boundary.
  BENCHMARK_RUNNER: 'BenchmarkRunner',

  // Onboarding stack routes (mounted via OnboardingStack when
  // uiStore.hasCompletedOnboarding is false; see App.tsx SwitchPoint).
  ONBOARDING: {
    SPLASH: 'OnboardingSplash',
    STEP_1: 'Onboarding1',
    STEP_2: 'Onboarding2',
    STEP_3: 'Onboarding3',
    STEP_4: 'Onboarding4',
    STEP_5: 'Onboarding5',
    STEP_6: 'Onboarding6',
  } as const,
} as const;
