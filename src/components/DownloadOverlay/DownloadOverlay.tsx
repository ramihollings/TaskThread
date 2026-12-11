import React, {useContext, useEffect, useRef} from 'react';
import {View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {observer} from 'mobx-react';
import {reaction} from 'mobx';

import {modelStore, palStore, uiStore} from '../../store';
import {DownloadBanner} from './DownloadBanner';
import {overlayStyles as createStyles} from './styles';
import {useStatusAnnouncement, useTheme} from '../../hooks';
import {L10nContext} from '../../utils';
import {t} from '../../locales';

const DOWNLOAD_MILESTONES = [75, 50, 25] as const;

interface TrackedDownload {
  name: string;
  lastMilestone: number;
}

/**
 * Shows download activity in reserved space inside the workspace shell.
 * During onboarding, the floating fallback keeps active work reachable. The banner
 * self-hides when there's no non-dismissed active download. Multi-download
 * UI lives on the Models screen — the banner sends users there via its
 * body-tap and surfaces a `+N` badge to telegraph what's behind.
 *
 * Also acts as the single coordinator for screen reader download milestone
 * announcements (start, 25%, 50%, 75%, completion, cancellation, failure).
 */
export const DownloadOverlay: React.FC<{floating?: boolean}> = observer(
  ({floating = false}) => {
    const insets = useSafeAreaInsets();
    const theme = useTheme();
    const l10n = useContext(L10nContext);
    const styles = createStyles(theme, insets.top);
    const trackedDownloads = useRef<Map<string, TrackedDownload>>(new Map());
    const {announce} = useStatusAnnouncement({cooldownMs: 0});

    // Clear the per-download dismissal when a download disappears (completed
    // or cancelled) so the next ready-to-load surface isn't pre-suppressed,
    // and announce coarse download lifecycle milestones from one coordinator.
    useEffect(() => {
      return reaction(
        () =>
          modelStore.activeDownloads.map(d => ({
            modelId: d.modelId,
            progress: Number.isFinite(d.progress) ? d.progress : 0,
            modelName: d.model.name,
          })),
        active => {
          const currentIds = new Set(active.map(d => d.modelId));

          active.forEach(d => {
            const pal = palStore.pals.find(
              p =>
                p.source === 'local' &&
                p.defaultModel &&
                p.defaultModel.id === d.modelId,
            );
            const subject = pal ? pal.name : d.modelName;

            let entry = trackedDownloads.current.get(d.modelId);
            if (!entry) {
              entry = {name: subject, lastMilestone: 0};
              trackedDownloads.current.set(d.modelId, entry);
              announce(
                t(l10n.downloadBanner.downloadStarted, {name: subject}),
                {priority: 'polite'},
              );
            }

            const crossedMilestone = DOWNLOAD_MILESTONES.find(
              m => d.progress >= m && m > entry!.lastMilestone,
            );
            if (crossedMilestone !== undefined) {
              entry.lastMilestone = crossedMilestone;
              announce(
                t(l10n.downloadBanner.downloadProgress, {
                  name: entry.name,
                  percent: crossedMilestone,
                }),
                {priority: 'polite'},
              );
            }
          });

          trackedDownloads.current.forEach((entry, id) => {
            if (!currentIds.has(id)) {
              uiStore.clearDownloadBannerDismissal(id);

              const failedForModel =
                modelStore.downloadError?.metadata?.modelId === id;
              const model = modelStore.models.find(m => m.id === id);

              if (failedForModel) {
                announce(
                  t(l10n.downloadBanner.downloadFailed, {name: entry.name}),
                  {priority: 'assertive'},
                );
              } else if (model?.isDownloaded) {
                announce(
                  t(l10n.downloadBanner.downloadComplete, {name: entry.name}),
                  {priority: 'polite'},
                );
              } else {
                announce(
                  t(l10n.downloadBanner.downloadCancelled, {name: entry.name}),
                  {priority: 'polite'},
                );
              }

              trackedDownloads.current.delete(id);
            }
          });
        },
        {fireImmediately: true},
      );
    }, [announce, l10n.downloadBanner]);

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
