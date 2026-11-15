import React, {useEffect, useRef} from 'react';
import {View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {observer} from 'mobx-react';
import {reaction} from 'mobx';

import {modelStore, uiStore} from '../../store';
import {DownloadBanner} from './DownloadBanner';
import {overlayStyles as createStyles} from './styles';
import {useTheme} from '../../hooks';

/**
 * Shows download activity in reserved space inside the workspace shell.
 * During onboarding, the floating fallback keeps active work reachable. The banner
 * self-hides when there's no non-dismissed active download. Multi-download
 * UI lives on the Models screen — the banner sends users there via its
 * body-tap and surfaces a `+N` badge to telegraph what's behind.
 */
export const DownloadOverlay: React.FC<{floating?: boolean}> = observer(
  ({floating = false}) => {
    const insets = useSafeAreaInsets();
    const theme = useTheme();
    const styles = createStyles(theme, insets.top);
    const previousIds = useRef<Set<string>>(new Set());

    // Clear the per-download dismissal when a download disappears (completed
    // or cancelled) so the next ready-to-load surface isn't pre-suppressed.
    useEffect(() => {
      return reaction(
        () => modelStore.activeDownloads.map(d => d.modelId),
        ids => {
          const current = new Set(ids);
          previousIds.current.forEach(id => {
            if (!current.has(id)) {
              uiStore.clearDownloadBannerDismissal(id);
            }
          });
          previousIds.current = current;
        },
        {fireImmediately: true},
      );
    }, []);

    if (
      !modelStore.activeDownloads.some(
        d => !uiStore.isDownloadBannerDismissed(d.modelId),
      )
    ) {
      return null;
    }
    return (
      <View
        pointerEvents="box-none"
        style={floating ? styles.floating : styles.root}>
        <DownloadBanner />
      </View>
    );
  },
);
