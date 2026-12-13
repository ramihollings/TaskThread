import {avatarPresence} from '../services/avatarPresence';
/**
 * useDeepLinking Hook
 *
 * Routes Android widget shortcuts, hub links and iOS Shortcuts
 * Must be called from a component inside NavigationContainer
 */

import {useEffect, useCallback} from 'react';
import {Alert, Linking} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {deepLinkService, DeepLinkParams} from '../services/DeepLinkService';
import {isHubLink, parseHubRunURL} from '../services/hubRunLink';
import {chatSessionStore, palStore, deepLinkStore, uiStore} from '../store';
import {ROUTES} from '../utils/navigationConstants';
import {
  isBenchmarkRunnerUrl,
  parseBenchmarkAutostart,
} from '../__automation__/benchmarkRoute';

/**
 * Hook for handling deep link navigation
 * Call this once in a component inside NavigationContainer
 */
export const useDeepLinking = () => {
  const navigation = useNavigation<any>();

  const handleChatDeepLink = useCallback(
    async (palId: string, palName?: string, message?: string) => {
      try {
        // Find the pal
        const pal = palStore.pals.find(p => p.id === palId);

        if (!pal) {
          console.error(`Pal not found: ${palId} (${palName})`);

          // Show user-friendly error message
          Alert.alert(
            'Thread Not Found',
            `The thread "${palName || palId}" could not be found. It may have been deleted or is not available on this device.`,
            [{text: 'OK'}],
          );
          return;
        }

        // Store message to prefill if provided
        if (message) {
          deepLinkStore.setPendingMessage(message);
        }

        // Set the pal as active
        await chatSessionStore.setActivePal(pal.id);

        navigation.navigate(ROUTES.CHAT);
      } catch (error) {
        console.error('Error handling chat deep link:', error);

        // Show user-friendly error message
        Alert.alert(
          'Error Opening Chat',
          'An error occurred while trying to open the chat. Please try again.',
          [{text: 'OK'}],
        );
      }
    },
    [navigation],
  );

  // Validates a raw hub/run URL and, if valid, parks it for the sheet host to
  // present. Shared by the iOS native-emitter and Android prod Linking paths.
  // An invalid link surfaces a message and writes nothing (validation precedes
  // side effects).
  const handleHubRunLink = useCallback((url: string) => {
    const request = parseHubRunURL(url);
    if (!request) {
      Alert.alert(
        uiStore.l10n.models.hubRun.invalidLinkTitle,
        uiStore.l10n.models.hubRun.invalidLinkMessage,
        [{text: uiStore.l10n.common.ok}],
      );
      return;
    }
    deepLinkStore.setPendingHubRun(request);
  }, []);

  const handleDeepLink = useCallback(
    async (params: DeepLinkParams) => {
      console.log('Handling deep link:', params);

      // Automation-bridge dispatch (E2E-only). DCE-stripped in prod because
      // __E2E__ inlines to false and the require() inside the gate is never
      // reached. See src/__automation__/deepLink.ts.
      if (__E2E__) {
        const {dispatchAutomationDeepLink} = require('../__automation__');
        if (await dispatchAutomationDeepLink(params, navigation)) {
          return;
        }
      }

      // Handle chat deep links
      if (params.host === 'chat' && params.queryParams) {
        const {palId, palName, message} = params.queryParams;

        if (palId) {
          await handleChatDeepLink(palId, palName, message);
        }
      }

      // Handle hub/run download deep links (iOS native-emitter path). Only the
      // exact hub/run route is handled; unknown hub paths are ignored silently,
      // matching the prod Linking path.
      if (isHubLink(params.url)) {
        handleHubRunLink(params.url);
      }
    },
    [handleChatDeepLink, handleHubRunLink, navigation],
  );

  useEffect(() => {
    // Initialize deep link service
    deepLinkService.initialize();

    // Add deep link handler
    const removeListener = deepLinkService.addListener(handleDeepLink);

    // Cleanup on unmount
    return () => {
      removeListener();
      deepLinkService.cleanup();
    };
  }, [handleDeepLink]);

  // Share the Linking subscription across cold starts and warm intents.
  // Widget links have fixed destinations only. They never carry draft text,
  // start recording or send a message.
  useEffect(() => {
    const route = (url: string | null) => {
      if (!url) return;
      if (__E2E__ && isBenchmarkRunnerUrl(url)) {
        navigation.navigate(ROUTES.BENCHMARK_RUNNER, {
          autostart: parseBenchmarkAutostart(url),
        });
        return;
      }
      if (isHubLink(url)) {
        handleHubRunLink(url);
        return;
      }
      if (!uiStore.hasCompletedOnboarding) return;
      switch (url) {
        case 'taskthread://widget/task':
          navigation.navigate(ROUTES.PROJECTS, {
            createTask: true,
            projectId: null,
          });
          break;
        case 'taskthread://notification/open':
          avatarPresence.openedAlert();
          break;
        case 'taskthread://widget/voice':
          avatarPresence.openedAlert();
          navigation.navigate(ROUTES.CAPTURE);
          break;
        case 'taskthread://widget/chat':
          navigation.navigate(ROUTES.CHAT);
          break;
        case 'taskthread://widget/home':
          navigation.navigate(ROUTES.THREAD);
          break;
      }
    };

    let waitingForLaunch = true;
    Linking.getInitialURL()
      .then(url => {
        if (waitingForLaunch) route(url);
      })
      .catch(() => {
        // A missing launch URL must not disable warm intents.
      });
    let sub: {remove: () => void} | undefined;
    try {
      sub = Linking.addEventListener('url', ({url}) => {
        waitingForLaunch = false;
        route(url);
      });
    } catch {
      // A native subscription failure still leaves cold launch available.
    }
    return () => {
      waitingForLaunch = false;
      sub?.remove();
    };
  }, [handleHubRunLink, navigation]);
};

/**
 * Hook for the hub/run landing-sheet host. Reads the parked request and clears
 * it once the sheet is dismissed (single-writer clear / consumed-once).
 */
export const useHubRunSheet = () => {
  return {
    pendingHubRun: deepLinkStore.pendingHubRun,
    clearPendingHubRun: () => {
      deepLinkStore.clearPendingHubRun();
    },
  };
};

/**
 * Hook for accessing pending message state
 * Can be called from any component (doesn't require navigation)
 */
export const usePendingMessage = () => {
  return {
    pendingMessage: deepLinkStore.pendingMessage,
    pendingMessageMode: deepLinkStore.pendingMessageMode,
    clearPendingMessage: () => {
      deepLinkStore.clearPendingMessage();
    },
  };
};
