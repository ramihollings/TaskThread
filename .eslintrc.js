module.exports = {
  root: true,
  extends: [
    '@react-native',
    // put Prettier last so it can disable conflicting ESLint rules
    'plugin:prettier/recommended',
  ],
  globals: {
    // Compile-time-defined flag (see babel.config.js `transform-define`).
    // Declared as a global so ESLint's no-undef rule doesn't trip.
    __E2E__: 'readonly',
    __E2E_SKIP_ONBOARDING__: 'readonly',
  },
  ignorePatterns: [
    'coverage/',
    'node_modules/',
    'vendor/bundle/',
    'firebase/functions/lib/',
    'android/',
    'ios/',
    'build/',
    'dist/',
    'e2e/',
  ],
  rules: {
    'prettier/prettier': 'error',
    // Explicitly detached async work uses `void promise` as a statement.
    // Keep void expressions forbidden so discarded values cannot hide in data flow.
    'no-void': ['warn', {allowAsStatement: true}],
    // Single writer for `agentUiState` is `chatSessionStore.setAgentUiState`;
    // every UI flag derives from it via `@computed`. Ban imperative
    // setters like `setIsGeneratingToolCall` so a regression that
    // reintroduces them is caught at lint time even if TypeScript
    // accepts the new method.
    'no-restricted-syntax': [
      'error',
      {
        selector:
          "CallExpression[callee.property.name='setIsGeneratingToolCall']",
        message:
          'Imperative agent-status setters are banned. Drive agentUiState through agentStateReducer + chatSessionStore.setAgentUiState.',
      },
    ],
  },
  overrides: [
    {
      // Build tools and Functions tests run under Node.
      files: ['scripts/**/*.js', 'firebase/functions/test/**/*.js'],
      env: {node: true, es2021: true},
    },
    {
      // Nothing inside src/ (outside src/__automation__/) may import from
      // the automation bridge. The bridge only ships in the E2E flavor and
      // any stray import could drag it into the prod bundle, defeating DCE.
      // The allow-list below re-enables the rule only for App.tsx and the
      // deep-link hook — the two legitimate mount points.
      //
      // The same rule also seeds the Paper-import discipline blocklist:
      // Paper symbols whose DS replacement has shipped get banned
      // per-symbol as call-sites migrate.
      //
      // No per-folder Paper carve-out is wired yet because the blocklist
      // only contains 'Surface', and none of the wrap-Paper DS folders
      // (Switch/Checkbox/RadioButton/Dropdown) import Surface. Each
      // future blocklist entry that overlaps a wrap-Paper folder gets
      // its own allowance in lock-step with the addition.
      files: ['src/**/*.{ts,tsx}'],
      excludedFiles: ['src/__automation__/**'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              {
                name: 'react-native-paper',
                importNames: ['Surface'],
                message:
                  "DS replacement available: import 'Surface' from 'src/components/ui' instead. Locked thin Paper set: Text, Button, IconButton, Portal, Provider.",
              },
              {
                name: 'react-native-paper',
                importNames: ['Switch'],
                message:
                  "DS replacement available: import 'Switch' or 'LabeledSwitchRow' from 'src/components/ui' instead.",
              },
            ],
            patterns: [
              {
                group: ['**/__automation__', '**/__automation__/**'],
                message:
                  'Do not import from src/__automation__/ outside the automation folder itself. See src/__automation__/README.md.',
              },
              {
                // Lane B (autonomous phone agent) is sideload-only and
                // must be completely absent from the prod Play build
                // (Google Play prohibits accessibility-based autonomous
                // agents). Only the sideload-wired screen may import it;
                // nothing in the prod entry's import graph may reach it.
                group: ['**/phoneAgent', '**/phoneAgent/**'],
                message:
                  'Do not import from src/phoneAgent/ outside the phone-agent folder itself. Lane B is sideload-only (see src/phoneAgent/README.md).',
              },
            ],
          },
        ],
      },
    },
    {
      // Carve-out for the wrap-Paper DS Switch folder so it can wrap
      // Paper's Switch while keeping Surface and internal-boundary bans active.
      files: ['src/components/ui/Switch/**/*.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              {
                name: 'react-native-paper',
                importNames: ['Surface'],
                message:
                  "DS replacement available: import 'Surface' from 'src/components/ui' instead. Locked thin Paper set: Text, Button, IconButton, Portal, Provider.",
              },
            ],
            patterns: [
              {
                group: ['**/__automation__', '**/__automation__/**'],
                message:
                  'Do not import from src/__automation__/ outside the automation folder itself. See src/__automation__/README.md.',
              },
              {
                group: ['**/phoneAgent', '**/phoneAgent/**'],
                message:
                  'Do not import from src/phoneAgent/ outside the phone-agent folder itself. Lane B is sideload-only (see src/phoneAgent/README.md).',
              },
            ],
          },
        ],
      },
    },
    {
      // Accessibility guardrail: require explicit accessible names on
      // IconButton, Switch, and TextInput JSX elements across production code.
      files: ['src/**/*.tsx'],
      excludedFiles: [
        'src/__automation__/**',
        'src/**/__tests__/**',
        'src/**/__mocks__/**',
      ],
      rules: {
        'no-restricted-syntax': [
          'error',
          {
            selector:
              "CallExpression[callee.property.name='setIsGeneratingToolCall']",
            message:
              'Imperative agent-status setters are banned. Drive agentUiState through agentStateReducer + chatSessionStore.setAgentUiState.',
          },
          {
            selector:
              "JSXOpeningElement[name.name=/^(IconButton|PaperIconButton|DSIconButton)$/]:not(:has(JSXAttribute[name.name='accessibilityLabel']))",
            message:
              'Interactive IconButton must specify a localized accessibilityLabel (or use a decorative non-interactive Icon hidden from assistive tech).',
          },
          {
            selector:
              "JSXOpeningElement[name.name=/^(Switch|PaperSwitch)$/]:not(:has(JSXAttribute[name.name='accessibilityLabel']))",
            message:
              'Switch must specify accessibilityLabel or use LabeledSwitchRow from src/components/ui.',
          },
          {
            selector:
              "JSXOpeningElement[name.name=/^(TextInput|PaperTextInput)$/]:not(:has(JSXAttribute[name.name='accessibilityLabel'])):not(:has(JSXAttribute[name.name='label']))",
            message:
              'TextInput must specify accessibilityLabel or label so screen readers announce the field name.',
          },
        ],
      },
    },
    {
      // Mechanical guard against raw hex literals in any DS family's
      // styles.ts. Tokens-only contract: every color flows through
      // theme.colors.* (or theme.interaction.*). Scoped intentionally
      // narrow — DS test fixtures may still need literal hex; component
      // .tsx files don't have inline styles.
      files: ['src/components/ui/**/styles.ts'],
      rules: {
        'no-restricted-syntax': [
          'error',
          {
            selector: 'Literal[value=/^#[0-9a-fA-F]{3,8}$/]',
            message:
              'Raw hex literal in DS styles.ts is banned — read the color through theme.colors.* (or theme.interaction.*) instead. If the value genuinely cannot come from a token, surface it as a token-layer gap, not a styles.ts string.',
          },
        ],
      },
    },
    {
      files: ['App.tsx', 'src/hooks/useDeepLinking.ts'],
      rules: {
        'no-restricted-imports': 'off',
      },
    },
    {
      // Lane B: the sideload-wired screen is the single sanctioned
      // importer of src/phoneAgent/ (it is itself gated on
      // __PHONE_AGENT__ and never referenced from the prod navigator),
      // and the gating test imports that screen to assert the stub.
      // Everything else stays banned — the CI bundle-grep is the
      // ground truth that no prod import chain reaches src/phoneAgent/.
      files: [
        'src/screens/PhoneAgent/**',
        'src/phoneAgent/__tests__/gating.test.tsx',
      ],
      rules: {
        'no-restricted-imports': 'off',
      },
    },
    {
      // The agent runner module is the producer of AgentEvents and
      // does not consume the store; tests for it sometimes need to
      // reach for low-level surfaces. The ban above doesn't fire
      // here anyway (no setIsGeneratingToolCall anywhere in the
      // module), but scope-out for clarity.
      files: ['src/services/agent/**'],
      rules: {
        'no-restricted-syntax': 'off',
      },
    },
  ],
};
